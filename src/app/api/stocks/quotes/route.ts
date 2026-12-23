import { createBoundedCache } from "@/lib/boundedCache";
import { describeError } from "@/lib/errorLog";
import { FscError } from "@/lib/fsc/errors";
import { getFscDomesticStockQuote } from "@/lib/fsc/stock";
import { CROSS_ORIGIN_FAILURE, isSameOriginRequest, readJsonObject } from "@/lib/security/request-guard";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { StockQuote } from "@/types/stock";

export const runtime = "nodejs";
const MAX_QUOTE_SYMBOLS = 20;
const QUOTE_FETCH_CONCURRENCY = 5;
const QUOTE_CACHE_TTL = 1000 * 60 * 60 * 6;
const NOT_FOUND_CACHE_TTL = 1000 * 60 * 10;
const MAX_CACHE_SIZE = 500;
const MAX_BODY_BYTES = 16 * 1024;

const FAILURE_MESSAGES = {
  NOT_FOUND: "최근 거래일 종가를 찾지 못했습니다.",
  UPSTREAM_ERROR: "최근 종가를 가져오지 못했습니다. 잠시 후 다시 시도해주세요.",
  DAILY_LIMIT_EXCEEDED: "오늘 새로 조회할 수 있는 종목 수를 넘었습니다. 내일 다시 시도해주세요.",
};
// 함수가 아직 없을 때의 code(PostgREST, PostgreSQL).
const MISSING_FUNCTION_CODES = ["PGRST202", "42883"];

type QuoteFailure = {
  symbol: string;
  code: keyof typeof FAILURE_MESSAGES;
  message: string;
};

const quoteCache = createBoundedCache<StockQuote>({ ttlMs: QUOTE_CACHE_TTL, maxSize: MAX_CACHE_SIZE });
// 정상 조회했는데 결과가 없던 종목만 담는다. 일시 장애를 담으면 복구 뒤에도 실패로 보인다.
const notFoundCache = createBoundedCache<true>({ ttlMs: NOT_FOUND_CACHE_TTL, maxSize: MAX_CACHE_SIZE });
const pendingQuoteRequests = new Map<string, Promise<StockQuote>>();

const getCachedDomesticStockQuote = async (symbol: string) => {
  const cached = quoteCache.get(symbol);
  if (cached) return cached;

  if (notFoundCache.get(symbol)) throw new FscError("NOT_FOUND");

  const pending = pendingQuoteRequests.get(symbol);
  if (pending) return pending;

  const quoteRequest = getFscDomesticStockQuote(symbol)
    .then((quote) => {
      quoteCache.set(symbol, quote);
      return quote;
    })
    .catch((error: unknown) => {
      if (describeError(error).code === "NOT_FOUND") notFoundCache.set(symbol, true);
      throw error;
    })
    .finally(() => {
      pendingQuoteRequests.delete(symbol);
    });

  pendingQuoteRequests.set(symbol, quoteRequest);
  return quoteRequest;
};

// 캐시나 진행 중인 요청으로 답할 수 있는 종목은 외부 API를 부르지 않는다.
const needsUpstreamFetch = (symbol: string) =>
  !quoteCache.get(symbol) && !notFoundCache.get(symbol) && !pendingQuoteRequests.has(symbol);

/**
 * 사용자별 하루 외부 조회 종목 수를 DB에서 센다. 거절되면 실패 code를 돌려준다.
 * 마이그레이션 전이거나 서비스 키가 없는 환경에서는 기존처럼 조회를 허용한다.
 */
const takeDailyQuota = async (
  userId: string,
  symbolCount: number,
): Promise<"DAILY_LIMIT_EXCEEDED" | "UPSTREAM_ERROR" | null> => {
  let service: ReturnType<typeof createServiceClient>;
  try {
    service = createServiceClient();
  } catch {
    console.error("stock-quotes-daily-quota-skipped", { code: "SERVICE_NOT_CONFIGURED" });
    return null;
  }

  const { data, error } = await service.rpc("take_stock_quote_daily_quota", {
    p_user_id: userId,
    p_symbol_count: symbolCount,
  });

  if (error) {
    const { code } = describeError(error);
    console.error("stock-quotes-daily-quota-failed", { code });
    return MISSING_FUNCTION_CODES.includes(code) ? null : "UPSTREAM_ERROR";
  }

  return data === true ? null : "DAILY_LIMIT_EXCEEDED";
};

export async function POST(request: Request) {
  // 다른 사이트가 보낸 요청은 세션 조회와 요청 제한 소모 전에 거절한다.
  if (!isSameOriginRequest(request.headers, process.env.NEXT_PUBLIC_SITE_URL)) {
    const { status, code, message } = CROSS_ORIGIN_FAILURE;
    return Response.json({ message, code }, { status });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json(
        { message: "로그인이 필요한 요청입니다." },
        { status: 401 },
      );
    }

    const parsed = await readJsonObject(request, MAX_BODY_BYTES);
    if (!parsed.ok) {
      return Response.json({ message: parsed.message, code: parsed.code }, { status: parsed.status });
    }

    // 한도(분당 30회)는 DB 함수에 고정되어 있다. 호출자가 값을 정하면 사용자가 RPC를
    // 직접 불러 카운터를 초기화할 수 있으므로 인자를 보내지 않는다.
    const { data: rateLimitRows, error: rateLimitError } = await supabase.rpc(
      "take_stock_quote_rate_limit",
    );

    if (rateLimitError) {
      console.error("stock-quotes-rate-limit-failed", describeError(rateLimitError));
      return Response.json({ message: "잠시 후 다시 시도해주세요." }, { status: 500 });
    }

    const rateLimit = Array.isArray(rateLimitRows) ? rateLimitRows[0] : rateLimitRows;
    if (!rateLimit?.is_allowed) {
      return Response.json(
        { message: "최근 종가 업데이트 요청이 너무 많습니다. 잠시 후 다시 시도해주세요." },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit?.retry_after || 1) },
        },
      );
    }

    const { body } = parsed;
    const symbols = Array.isArray(body.symbols)
      ? body.symbols
          .filter((symbol): symbol is string => typeof symbol === "string")
          .map((symbol) => symbol.trim().toUpperCase())
          .filter((symbol) => /^[0-9A-Z]{6}$/.test(symbol))
      : [];

    if (!symbols.length) {
      return Response.json({ quotes: [] });
    }

    const uniqueSymbols = [...new Set(symbols)];

    if (uniqueSymbols.length > MAX_QUOTE_SYMBOLS) {
      return Response.json(
        { message: `최근 종가는 한 번에 ${MAX_QUOTE_SYMBOLS}개 종목까지 조회할 수 있습니다.` },
        { status: 400 },
      );
    }

    const quotes: StockQuote[] = [];
    const failures: QuoteFailure[] = [];

    const uncachedSymbols = uniqueSymbols.filter(needsUpstreamFetch);
    const quotaFailure = uncachedSymbols.length
      ? await takeDailyQuota(user.id, uncachedSymbols.length)
      : null;
    const blockedSymbols = quotaFailure ? uncachedSymbols : [];
    const allowedSymbols = uniqueSymbols.filter((symbol) => !blockedSymbols.includes(symbol));

    for (let index = 0; index < allowedSymbols.length; index += QUOTE_FETCH_CONCURRENCY) {
      const batch = allowedSymbols.slice(index, index + QUOTE_FETCH_CONCURRENCY);
      const results = await Promise.allSettled(batch.map(getCachedDomesticStockQuote));

      results.forEach((result, resultIndex) => {
        if (result.status === "fulfilled") {
          quotes.push(result.value);
          return;
        }

        // 외부 API 문구나 환경 변수 이름이 섞일 수 있으므로 원래 메시지는 내보내지 않는다.
        const reason = describeError(result.reason);
        const code = reason.code === "NOT_FOUND" ? "NOT_FOUND" : "UPSTREAM_ERROR";
        if (code === "UPSTREAM_ERROR") console.error("stock-quote-failed", reason);
        failures.push({ symbol: batch[resultIndex], code, message: FAILURE_MESSAGES[code] });
      });
    }

    if (quotaFailure) {
      failures.push(
        ...blockedSymbols.map((symbol) => ({
          symbol,
          code: quotaFailure,
          message: FAILURE_MESSAGES[quotaFailure],
        })),
      );
    }

    if (!quotes.length && failures.length) {
      const isLimitOnly = failures.every((failure) => failure.code === "DAILY_LIMIT_EXCEEDED");
      return Response.json(
        { message: failures[0].message, code: failures[0].code, failures },
        { status: isLimitOnly ? 429 : 502 },
      );
    }

    return Response.json({ quotes, failures });
  } catch (error) {
    console.error("stock-quotes-failed", describeError(error));
    return Response.json(
      { message: "잠시 후 다시 시도해주세요." },
      { status: 500 },
    );
  }
}
