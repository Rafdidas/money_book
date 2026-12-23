import { createReportLimiter } from "@/lib/security/report-limiter";
import { isAppUrl, readBodyWithLimit } from "@/lib/security/request-guard";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";

const MAX_REPORT_BYTES = 16 * 1024;
const MAX_URI_LENGTH = 2_000;
const KNOWN_DIRECTIVES = new Set([
  "base-uri", "block-all-mixed-content", "child-src", "connect-src", "default-src",
  "fenced-frame-src", "font-src", "form-action", "frame-ancestors", "frame-src", "img-src",
  "manifest-src", "media-src", "navigate-to", "object-src", "prefetch-src",
  "require-trusted-types-for", "sandbox", "script-src", "script-src-attr", "script-src-elem",
  "style-src", "style-src-attr", "style-src-elem", "trusted-types", "upgrade-insecure-requests",
  "webrtc", "worker-src",
]);

// 인스턴스 메모리의 최선 노력 제한이다. 서버리스에서는 인스턴스마다 따로 세고 재시작하면
// 초기화되므로 전체 저장량의 상한이 아니다. 전체 상한은 DB에서 걸어야 한다(보안 개선 3단계).
// IP 같은 요청자 정보는 쓰지도 남기지도 않는다.
const limiter = createReportLimiter({ maxPerWindow: 60, windowMs: 60_000, maxTracked: 500 });

type LegacyCspReport = {
  "document-uri"?: unknown;
  "blocked-uri"?: unknown;
  "effective-directive"?: unknown;
  disposition?: unknown;
  "status-code"?: unknown;
};

type ReportingApiCspReport = {
  type?: unknown;
  url?: unknown;
  body?: {
    blockedURL?: unknown;
    disposition?: unknown;
    documentURL?: unknown;
    effectiveDirective?: unknown;
    statusCode?: unknown;
  };
};

const sanitizeUri = (value: unknown) => {
  if (typeof value !== "string" || value.length > MAX_URI_LENGTH) return null;

  try {
    const url = new URL(value);
    // data: 같은 URI는 본문 자체가 경로라서 scheme만 남긴다.
    const sanitized = /^(https?|wss?):$/.test(url.protocol) ? `${url.origin}${url.pathname}` : url.protocol;
    // 퍼센트 인코딩으로 길어질 수 있어 정규화한 뒤에도 길이를 확인한다.
    return sanitized.length > MAX_URI_LENGTH ? null : sanitized;
  } catch {
    return null;
  }
};

const normalizeReportFields = ({
  documentUri: documentUriValue,
  blockedUri: blockedUriValue,
  effectiveDirective,
  disposition: dispositionValue,
  statusCode,
}: {
  documentUri: unknown;
  blockedUri: unknown;
  effectiveDirective: unknown;
  disposition: unknown;
  statusCode: unknown;
}) => {
  const documentUri = sanitizeUri(documentUriValue);
  const blockedUri = sanitizeUri(blockedUriValue);
  const disposition = dispositionValue === "reporting" ? "report" : dispositionValue;

  if (
    !documentUri ||
    typeof effectiveDirective !== "string" ||
    !KNOWN_DIRECTIVES.has(effectiveDirective) ||
    (disposition !== "report" && disposition !== "enforce") ||
    (statusCode !== undefined && (typeof statusCode !== "number" || !Number.isInteger(statusCode) || statusCode < 0 || statusCode > 999))
  ) {
    return null;
  }

  return {
    document_uri: documentUri,
    blocked_uri: blockedUri,
    effective_directive: effectiveDirective,
    disposition,
    status_code: statusCode ?? null,
  };
};

const normalizeReport = (payload: unknown) => {
  const legacyReport = (payload as { "csp-report"?: LegacyCspReport })?.["csp-report"];
  if (legacyReport) {
    return normalizeReportFields({
      documentUri: legacyReport["document-uri"],
      blockedUri: legacyReport["blocked-uri"],
      effectiveDirective: legacyReport["effective-directive"],
      disposition: legacyReport.disposition,
      statusCode: legacyReport["status-code"],
    });
  }

  const reportingApiReport = Array.isArray(payload)
    ? payload.find(
        (report): report is ReportingApiCspReport =>
          typeof report === "object" && report !== null && (report as ReportingApiCspReport).type === "csp-violation",
      )
    : null;

  if (!reportingApiReport?.body) return null;

  return normalizeReportFields({
    documentUri: reportingApiReport.body.documentURL ?? reportingApiReport.url,
    blockedUri: reportingApiReport.body.blockedURL,
    effectiveDirective: reportingApiReport.body.effectiveDirective,
    disposition: reportingApiReport.body.disposition,
    statusCode: reportingApiReport.body.statusCode,
  });
};

const isOwnDocument = (documentUri: string, request: Request) => {
  // scheme만 남긴 URI는 URL로 해석되지 않거나 http(s)가 아니라서 걸러진다.
  try {
    return isAppUrl(new URL(documentUri), request.headers.get("host"), process.env.NEXT_PUBLIC_SITE_URL);
  } catch {
    return false;
  }
};

// 브라우저가 스스로 보내는 보고라 Origin 검사는 하지 않고, 보고 대상 문서의 출처를 확인한다.
export async function POST(request: Request) {
  try {
    const body = await readBodyWithLimit(request, MAX_REPORT_BYTES);
    if (body === null) return new Response(null, { status: 413 });

    const report = normalizeReport(JSON.parse(body));
    if (!report || !isOwnDocument(report.document_uri, request)) {
      return new Response(null, { status: 204 });
    }

    const key = [report.document_uri, report.blocked_uri, report.effective_directive, report.disposition].join(" ");
    if (!limiter.take(key)) return new Response(null, { status: 204 });

    const { error } = await createServiceClient().from("csp_reports").insert(report);
    if (error) console.error("csp-report-insert-failed", error.code);
  } catch (error) {
    console.error("csp-report-rejected", error instanceof Error ? error.name : "unknown");
  }

  return new Response(null, { status: 204 });
}
