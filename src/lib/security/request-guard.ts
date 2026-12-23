/**
 * API 라우트가 공통으로 쓰는 요청 검사. Next나 Supabase에 의존하지 않는 순수 함수다.
 */

type GuardCode = "CROSS_ORIGIN" | "UNSUPPORTED_CONTENT_TYPE" | "PAYLOAD_TOO_LARGE" | "INVALID_JSON";

export type GuardFailure = {
  ok: false;
  status: 403 | 415 | 413 | 400;
  code: GuardCode;
  message: string;
};

export const CROSS_ORIGIN_FAILURE: GuardFailure = {
  ok: false,
  status: 403,
  code: "CROSS_ORIGIN",
  message: "허용되지 않은 요청입니다. 페이지를 새로고침한 뒤 다시 시도해주세요.",
};

const parseUrl = (value: string | null | undefined) => {
  if (!value) return null;

  try {
    return new URL(value);
  } catch {
    return null;
  }
};

/**
 * URL이 이 앱의 것인지 판단한다. 요청의 Host와 비교하므로 로컬과 Vercel 미리보기에서도
 * 별도 설정 없이 동작하고, 프록시 때문에 Host가 다르면 사이트 URL의 출처로 확인한다.
 */
export const isAppUrl = (url: URL, host: string | null, siteUrl: string | undefined) => {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;

  // 같은 프로토콜로 해석해야 `:443` 같은 기본 포트가 붙은 Host도 같게 비교된다.
  if (host && parseUrl(`${url.protocol}//${host}`)?.host === url.host) return true;

  return parseUrl(siteUrl)?.origin === url.origin;
};

/** 브라우저가 상태를 바꾸는 요청에 붙이는 헤더로 같은 출처인지 확인한다. */
export const isSameOriginRequest = (headers: Headers, siteUrl: string | undefined) => {
  if (headers.get("sec-fetch-site") === "cross-site") return false;

  // Origin이 없거나 "null"이면 URL로 해석되지 않아 여기서 거절된다.
  const origin = parseUrl(headers.get("origin"));

  return origin !== null && isAppUrl(origin, headers.get("host"), siteUrl);
};

/** 실제로 읽은 바이트가 상한을 넘으면 나머지를 읽지 않고 null을 돌려준다. */
export const readBodyWithLimit = async (request: Request, maxBytes: number) => {
  if (!request.body) return "";

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();

    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }

    text += decoder.decode(value, { stream: true });
  }
};

export const readJsonObject = async (
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; body: Record<string, unknown> } | GuardFailure> => {
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();

  if (mediaType !== "application/json") {
    return {
      ok: false,
      status: 415,
      code: "UNSUPPORTED_CONTENT_TYPE",
      message: "지원하지 않는 요청 형식입니다.",
    };
  }

  const invalidJson: GuardFailure = {
    ok: false,
    status: 400,
    code: "INVALID_JSON",
    message: "요청 내용이 올바르지 않습니다.",
  };

  try {
    const text = await readBodyWithLimit(request, maxBytes);

    if (text === null) {
      return {
        ok: false,
        status: 413,
        code: "PAYLOAD_TOO_LARGE",
        message: "요청 내용이 너무 큽니다.",
      };
    }

    const body: unknown = JSON.parse(text);

    return typeof body === "object" && body !== null && !Array.isArray(body)
      ? { ok: true, body: body as Record<string, unknown> }
      : invalidJson;
  } catch {
    return invalidJson;
  }
};
