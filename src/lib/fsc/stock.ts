import "server-only";

import { getFscConfig, getFscSecuritiesProductConfig } from "@/lib/fsc/config";
import { FscError, type FscErrorCode } from "@/lib/fsc/errors";
import type { StockQuote } from "@/types/stock";

type FscStockPriceItem = {
  basDt?: string;
  srtnCd?: string;
  clpr?: string;
  vs?: string;
  fltRt?: string;
};

type FscStockPriceResponse = {
  response?: {
    header?: {
      resultCode?: string;
    };
    body?: {
      items?: {
        item?: FscStockPriceItem | FscStockPriceItem[];
      };
    };
  };
};

const LOOKBACK_DAYS = 10;
const FETCH_TIMEOUT_MS = 8_000;

const toFscError = (error: unknown, fallback: FscErrorCode) => {
  const name = (error as { name?: unknown } | null)?.name;
  return new FscError(name === "TimeoutError" || name === "AbortError" ? "UPSTREAM_TIMEOUT" : fallback);
};

const toNumber = (value: string | undefined) => {
  const parsed = Number(String(value ?? "").replaceAll(",", "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatKstDate = (date: Date) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(date).replaceAll("-", "");
};

const getRecentBasDtRange = () => {
  const endDate = new Date();
  const beginDate = new Date(endDate);
  beginDate.setDate(endDate.getDate() - LOOKBACK_DAYS);

  return {
    beginBasDt: formatKstDate(beginDate),
    endBasDt: formatKstDate(endDate),
  };
};

const toItems = (item: FscStockPriceItem | FscStockPriceItem[] | undefined) => {
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
};

const toServiceKeyParam = (serviceKey: string) =>
  serviceKey.includes("%") ? serviceKey : encodeURIComponent(serviceKey);

const fetchFscPriceItems = async (
  endpoint: string,
  symbol: string,
  config: ReturnType<typeof getFscConfig>,
  range: ReturnType<typeof getRecentBasDtRange>,
) => {
  const normalizedSymbol = symbol.trim().toUpperCase();
  const params = new URLSearchParams({
    numOfRows: "10",
    pageNo: "1",
    resultType: "json",
    likeSrtnCd: normalizedSymbol,
    beginBasDt: range.beginBasDt,
    endBasDt: range.endBasDt,
  });
  // 원래 오류에는 서비스 키가 담긴 URL이나 외부 응답 조각이 들어갈 수 있어 code만 남긴다.
  let response: Response;
  try {
    response = await fetch(
      `${config.baseUrl}/${endpoint}?serviceKey=${toServiceKeyParam(config.serviceKey)}&${params}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
  } catch (error) {
    throw toFscError(error, "UPSTREAM_NETWORK");
  }

  if (!response.ok) throw new FscError("UPSTREAM_HTTP");

  let data: FscStockPriceResponse | null;
  try {
    data = (await response.json()) as FscStockPriceResponse | null;
  } catch (error) {
    throw toFscError(error, "UPSTREAM_PARSE");
  }

  if (data?.response?.header?.resultCode !== "00") throw new FscError("UPSTREAM_RESULT");

  return toItems(data.response?.body?.items?.item)
    .filter((item) => item.srtnCd?.trim().toUpperCase() === normalizedSymbol && item.basDt)
    .sort((left, right) => String(right.basDt).localeCompare(String(left.basDt)));
};

export const getFscDomesticStockQuote = async (symbol: string): Promise<StockQuote> => {
  const normalizedSymbol = symbol.trim().toUpperCase();
  const stockConfig = getFscConfig();
  const range = getRecentBasDtRange();
  const stockItems = await fetchFscPriceItems(
    "getStockPriceInfo_V3",
    normalizedSymbol,
    stockConfig,
    range,
  );
  let quote = stockItems[0];

  if (!quote) {
    const productConfig = getFscSecuritiesProductConfig();
    const etfItems = await fetchFscPriceItems(
      "getETFPriceInfo_V3",
      normalizedSymbol,
      productConfig,
      range,
    );
    quote = etfItems[0];
  }

  if (!quote) {
    // 주식시세와 ETF시세를 모두 정상 조회했지만 결과가 없는 경우다.
    throw new FscError("NOT_FOUND");
  }

  return {
    symbol: normalizedSymbol,
    currentPrice: toNumber(quote.clpr),
    dailyChange: toNumber(quote.vs),
    dailyChangeRate: toNumber(quote.fltRt),
    baseDate: quote.basDt,
    updatedAt: new Date().toISOString(),
  };
};
