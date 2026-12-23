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
  getStockHoldingsStorageKey,
  isLegacyStockImportSkipped,
  readStoredInvestmentAccountLimits,
  readStoredInvestmentStocks,
  readStoredStockQuotes,
  skipLegacyStockImport,
  writeStoredInvestmentAccountLimits,
  writeStoredInvestmentStocks,
} from "./storage";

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

      try {
        let [stocks, limits] = await Promise.all([
          getInvestmentStocks(),
          getInvestmentAccountLimits(limitYear),
        ]);
        const legacyStocks = readStoredInvestmentStocks(storageOwnerKey);
        const legacyLimits = readStoredInvestmentAccountLimits(storageOwnerKey, limitYear);

        if (stocks.length) {
          // DB에 기록이 있었다면 나중에 모두 지워도 옛 기록이 되살아나지 않게 한다.
          if (!isCancelled && legacyStocks.length) skipLegacyStockImport(storageOwnerKey);
        } else if (legacyStocks.length && !isLegacyStockImportSkipped(storageOwnerKey)) {
          stocks = await createInvestmentStocks(legacyStocks.map(toInvestmentStockPayload));
          window.localStorage.removeItem(getStockHoldingsStorageKey(storageOwnerKey));
        }

        for (const accountType of limitAccountTypes) {
          if (!limits[accountType] && legacyLimits[accountType]) {
            await upsertInvestmentAccountLimit(limitYear, accountType, legacyLimits[accountType]);
            limits = { ...limits, [accountType]: legacyLimits[accountType] };
          }
        }
        window.localStorage.removeItem(
          getInvestmentAccountLimitsStorageKey(storageOwnerKey, limitYear),
        );

        if (!isCancelled) {
          setStockQuotes(storedQuotes);
          setInvestmentStocks(stocks);
          setAccountLimits(limits);
          setAccountLimitInputs({
            ISA: limits.ISA ? limits.ISA.toLocaleString() : "",
            PENSION: limits.PENSION ? limits.PENSION.toLocaleString() : "",
          });
        }
      } catch (error) {
        if (!isCancelled) {
          alert(error instanceof Error ? error.message : "투자 데이터를 불러오지 못했습니다.");
        }
      }
    };

    void loadInvestments();

    return () => {
      isCancelled = true;
    };
  }, [alert, isAuthResolved, isDemoMode, limitYear, storageOwnerKey, today]);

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
  };
}
