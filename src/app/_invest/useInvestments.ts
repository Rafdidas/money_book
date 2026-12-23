"use client";

import { useEffect, useState } from "react";
import { useAppAlert } from "@/components/app-alert/AppAlertProvider";
import {
  createInvestmentStocks,
  getInvestmentAccountLimits,
  getInvestmentStocks,
  upsertInvestmentAccountLimit,
} from "@/lib/api/investments";
import { DEMO_STOCK_HOLDINGS_VERSION_STORAGE_KEY } from "@/lib/demo";
import type {
  InvestmentAccountLimits,
  InvestmentStock,
  LimitAccountType,
  StockQuote,
} from "@/types/stock";
import { parseFormattedNumber } from "@/utils/numberInput";
import { limitAccountTypes, toInvestmentStockPayload } from "./calculations";
import {
  createDemoInvestmentStocks,
  createDemoStockQuotes,
  currentDemoStockHoldingsVersion,
  getInvestmentAccountLimitsStorageKey,
  isLegacyStockImportSkipped,
  readLegacyStockImportIds,
  readStoredInvestmentAccountLimits,
  readStoredInvestmentStocks,
  readStoredStockQuotes,
  removeImportedLegacyStocks,
  shouldRefreshStockQuotes,
  skipLegacyStockImport,
  writeLegacyStockImportIds,
  writeStoredInvestmentAccountLimits,
  writeStoredInvestmentStocks,
} from "./storage";

const legacyStockImportErrorMessage =
  "이 브라우저에 남아 있던 옛 투자 기록을 옮기지 못했어요. 기록은 그대로 있고 다음에 자동으로 다시 옮기니, 직접 다시 입력하지 않아도 돼요.";

// 브라우저의 옛 보유 기록을 DB로 옮기고, 화면에 보일 목록을 돌려준다.
const importLegacyStocks = async (ownerKey: string, stocks: InvestmentStock[]) => {
  const legacyStocks = readStoredInvestmentStocks(ownerKey);
  if (!legacyStocks.length || isLegacyStockImportSkipped(ownerKey)) return stocks;

  const pendingIds = readLegacyStockImportIds(ownerKey, legacyStocks);
  if (stocks.length) {
    // 올리려던 적이 없으면, 나중에 DB 기록을 모두 지워도 옛 기록이 되살아나지 않게 한다.
    if (!pendingIds) {
      skipLegacyStockImport(ownerKey);
      return stocks;
    }
    // 한 문장으로 저장하므로 하나라도 있으면 지난 저장은 성공했고 응답만 잃은 것이다.
    if (stocks.some((stock) => pendingIds.includes(stock.id))) {
      removeImportedLegacyStocks(ownerKey);
      return stocks;
    }
  }

  const ids = pendingIds ?? legacyStocks.map(() => crypto.randomUUID());
  // 응답을 잃어도 같은 id로 다시 보낼 수 있게, 보내기 전에 저장한다.
  if (!pendingIds) writeLegacyStockImportIds(ownerKey, legacyStocks, ids);
  const created = await createInvestmentStocks(
    legacyStocks.map((stock, index) => ({ ...toInvestmentStockPayload(stock), id: ids[index] })),
  );
  removeImportedLegacyStocks(ownerKey);

  if (!stocks.length && created.length === legacyStocks.length) return created;
  try {
    return await getInvestmentStocks();
  } catch {
    return [...created, ...stocks];
  }
};

type UseInvestmentsOptions = {
  today: Date;
  limitYear: number;
  isAuthResolved: boolean;
  isDemoMode: boolean;
  storageOwnerKey: string;
};

export function useInvestments({
  today,
  limitYear,
  isAuthResolved,
  isDemoMode,
  storageOwnerKey,
}: UseInvestmentsOptions) {
  const { alert } = useAppAlert();
  const [stockQuotes, setStockQuotes] = useState<Record<string, StockQuote>>({});
  const [investmentStocks, setInvestmentStocks] = useState<InvestmentStock[]>([]);
  const [stockQuoteMessage, setStockQuoteMessage] = useState("");
  const [accountLimits, setAccountLimits] = useState<InvestmentAccountLimits>({
    ISA: 0,
    PENSION: 0,
  });
  const [accountLimitInputs, setAccountLimitInputs] = useState<Record<LimitAccountType, string>>({
    ISA: "",
    PENSION: "",
  });

  // 불러오기가 성공할 때마다 새 객체가 된다. 자동 종가 갱신은 객체마다 한 번만 판단한다.
  const [loadedInvestments, setLoadedInvestments] = useState<{
    ownerKey: string;
    needsQuoteRefresh: boolean;
  } | null>(null);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [isRetryingLoad, setIsRetryingLoad] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  // 인증, 데모, 계정이 바뀌면 이전 조회의 실패 상태는 해제한다.
  const loadContextKey = `${isAuthResolved}:${isDemoMode}:${storageOwnerKey}`;
  const [previousLoadContextKey, setPreviousLoadContextKey] = useState(loadContextKey);
  if (previousLoadContextKey !== loadContextKey) {
    setPreviousLoadContextKey(loadContextKey);
    setHasLoadError(false);
    setIsRetryingLoad(false);
  }

  const retryLoad = () => {
    if (isRetryingLoad) return;
    setIsRetryingLoad(true);
    setReloadCount((count) => count + 1);
  };

  const handleAccountLimitSave = async (accountType: LimitAccountType) => {
    const value = parseFormattedNumber(accountLimitInputs[accountType]);

    if (!Number.isFinite(value) || value < 0) {
      alert("연간 한도는 0원 이상의 금액으로 입력해주세요.");
      return;
    }

    const next = { ...accountLimits, [accountType]: value };
    try {
      if (isDemoMode) {
        writeStoredInvestmentAccountLimits(storageOwnerKey, limitYear, next);
      } else {
        await upsertInvestmentAccountLimit(limitYear, accountType, value);
      }
      setAccountLimits(next);
    } catch (error) {
      alert(error instanceof Error ? error.message : "연간 한도 저장에 실패했습니다.");
    }
  };

  useEffect(() => {
    if (!isAuthResolved) return;
    let isCancelled = false;

    const loadInvestments = async () => {
      const storedQuotes = readStoredStockQuotes(storageOwnerKey);
      setStockQuoteMessage("");

      if (isDemoMode) {
        let storedStocks = readStoredInvestmentStocks(storageOwnerKey);
        const storedLimits = readStoredInvestmentAccountLimits(storageOwnerKey, limitYear);

        if (
          window.localStorage.getItem(DEMO_STOCK_HOLDINGS_VERSION_STORAGE_KEY) !==
          currentDemoStockHoldingsVersion
        ) {
          if (!storedStocks.length) {
            storedStocks = createDemoInvestmentStocks(today);
            writeStoredInvestmentStocks(storageOwnerKey, storedStocks);
          }
          window.localStorage.setItem(
            DEMO_STOCK_HOLDINGS_VERSION_STORAGE_KEY,
            currentDemoStockHoldingsVersion,
          );
        }
        setStockQuotes(createDemoStockQuotes());
        if (!isCancelled) {
          setInvestmentStocks(storedStocks);
          setAccountLimits(storedLimits);
          setAccountLimitInputs({
            ISA: storedLimits.ISA ? storedLimits.ISA.toLocaleString() : "",
            PENSION: storedLimits.PENSION ? storedLimits.PENSION.toLocaleString() : "",
          });
        }
        return;
      }

      let stocks: InvestmentStock[];
      let limits: InvestmentAccountLimits;
      try {
        [stocks, limits] = await Promise.all([
          getInvestmentStocks(),
          getInvestmentAccountLimits(limitYear),
        ]);
      } catch {
        if (!isCancelled) {
          setHasLoadError(true);
          setIsRetryingLoad(false);
        }
        return;
      }

      // 계정이 바뀐 뒤에 옮기면 다른 계정에 저장되므로 이전을 시작하지 않는다.
      if (isCancelled) return;
      const legacyLimits = readStoredInvestmentAccountLimits(storageOwnerKey, limitYear);
      // 옛 기록 이전만 실패하면 조회한 데이터는 보여주고, 옛 기록은 남겨 다음에 다시 시도한다.
      const migrationErrors: unknown[] = [];

      try {
        stocks = await importLegacyStocks(storageOwnerKey, stocks);
      } catch {
        migrationErrors.push(new Error(legacyStockImportErrorMessage));
      }

      // 종목을 옮기는 동안 계정이 바뀌었을 수 있다.
      if (isCancelled) return;

      try {
        for (const accountType of limitAccountTypes) {
          if (!limits[accountType] && legacyLimits[accountType]) {
            await upsertInvestmentAccountLimit(limitYear, accountType, legacyLimits[accountType]);
            limits = { ...limits, [accountType]: legacyLimits[accountType] };
          }
        }
        window.localStorage.removeItem(
          getInvestmentAccountLimitsStorageKey(storageOwnerKey, limitYear),
        );
      } catch (error) {
        migrationErrors.push(error);
      }

      if (isCancelled) return;
      setStockQuotes(storedQuotes);
      setInvestmentStocks(stocks);
      setAccountLimits(limits);
      setAccountLimitInputs({
        ISA: limits.ISA ? limits.ISA.toLocaleString() : "",
        PENSION: limits.PENSION ? limits.PENSION.toLocaleString() : "",
      });
      setLoadedInvestments({
        ownerKey: storageOwnerKey,
        needsQuoteRefresh: shouldRefreshStockQuotes(storageOwnerKey),
      });
      setHasLoadError(false);
      setIsRetryingLoad(false);

      if (migrationErrors.length) {
        const [error] = migrationErrors;
        alert(error instanceof Error ? error.message : "투자 데이터를 불러오지 못했습니다.");
      }
    };

    void loadInvestments();

    return () => {
      isCancelled = true;
    };
  }, [alert, isAuthResolved, isDemoMode, limitYear, reloadCount, storageOwnerKey, today]);

  return {
    investmentStocks,
    setInvestmentStocks,
    accountLimits,
    accountLimitInputs,
    setAccountLimitInputs,
    handleAccountLimitSave,
    stockQuotes,
    setStockQuotes,
    stockQuoteMessage,
    setStockQuoteMessage,
    loadedInvestments,
    hasLoadError,
    isRetryingLoad,
    retryLoad,
  };
}
