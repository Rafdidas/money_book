"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useAppAlert } from "@/components/app-alert/AppAlertProvider";
import {
  createInvestmentStock,
  deleteInvestmentStock,
  updateInvestmentStock,
} from "@/lib/api/investments";
import type {
  InvestmentAccountType,
  InvestmentStock,
  StockSearchItem,
} from "@/types/stock";
import { parseFormattedNumber } from "@/utils/numberInput";
import { getInvestmentGroupKey } from "./calculations";
import { formatEditableNumber } from "./format";
import { writeStoredInvestmentStocks } from "./storage";

type UseInvestmentFormOptions = {
  isDemoMode: boolean;
  storageOwnerKey: string;
  investmentStocks: InvestmentStock[];
  setInvestmentStocks: Dispatch<SetStateAction<InvestmentStock[]>>;
  setSelectedGroupKey: Dispatch<SetStateAction<string>>;
  selectedStock: StockSearchItem | null;
  setSelectedStock: Dispatch<SetStateAction<StockSearchItem | null>>;
  setStockQuery: Dispatch<SetStateAction<string>>;
  setStockSearchItems: Dispatch<SetStateAction<StockSearchItem[]>>;
  refreshStockQuotes: (symbols?: string[], holdingSymbols?: string[]) => Promise<void>;
};

export function useInvestmentForm({
  isDemoMode,
  storageOwnerKey,
  investmentStocks,
  setInvestmentStocks,
  setSelectedGroupKey,
  selectedStock,
  setSelectedStock,
  setStockQuery,
  setStockSearchItems,
  refreshStockQuotes,
}: UseInvestmentFormOptions) {
  const { alert, confirm } = useAppAlert();
  const [stockPurchaseDate, setStockPurchaseDate] = useState("");
  const [stockQuantity, setStockQuantity] = useState("");
  const [stockUnitPrice, setStockUnitPrice] = useState("");
  const [stockAccountType, setStockAccountType] = useState<InvestmentAccountType>("GENERAL");
  const [stockMemo, setStockMemo] = useState("");
  const [editingStockId, setEditingStockId] = useState("");
  const [isStockSubmitting, setIsStockSubmitting] = useState(false);
  const [deletingStockId, setDeletingStockId] = useState("");
  const [isStockPanelOpen, setIsStockPanelOpen] = useState(true);
  // 저장을 기다리는 동안 삭제된 기록까지 반영한 보유 목록을 읽기 위한 ref다.
  const investmentStocksRef = useRef(investmentStocks);
  useEffect(() => {
    investmentStocksRef.current = investmentStocks;
  }, [investmentStocks]);

  const resetStockForm = useCallback(() => {
    setStockQuery("");
    setStockSearchItems([]);
    setSelectedStock(null);
    setStockPurchaseDate("");
    setStockQuantity("");
    setStockUnitPrice("");
    setStockAccountType("GENERAL");
    setStockMemo("");
    setEditingStockId("");
    // useState의 setter라 참조가 바뀌지 않는다.
  }, [setSelectedStock, setStockQuery, setStockSearchItems]);

  const startStockCreate = () => {
    resetStockForm();
    setIsStockPanelOpen(true);
  };

  const startStockEdit = (stock: InvestmentStock) => {
    setSelectedStock({
      symbol: stock.symbol,
      name: stock.name,
      market: stock.market,
    });
    setStockQuery(`${stock.name} (${stock.symbol})`);
    setStockSearchItems([]);
    setStockPurchaseDate(stock.purchaseDate ?? "");
    setStockQuantity(formatEditableNumber(stock.quantity));
    setStockUnitPrice(formatEditableNumber(stock.unitPrice));
    setStockAccountType(stock.accountType);
    setStockMemo(stock.memo);
    setEditingStockId(stock.id);
    setIsStockPanelOpen(true);
  };

  const handleStockSubmit = async () => {
    const quantity = parseFormattedNumber(stockQuantity);
    const unitPrice = parseFormattedNumber(stockUnitPrice);
    if (!selectedStock) {
      alert("종목을 선택해주세요.");
      return;
    }
    if (
      stockPurchaseDate &&
      Number.isNaN(new Date(`${stockPurchaseDate}T00:00:00`).getTime())
    ) {
      alert("구매일을 올바르게 입력해주세요.");
      return;
    }
    if (!quantity || quantity <= 0) {
      alert("수량을 입력해주세요.");
      return;
    }
    if (!unitPrice || unitPrice <= 0) {
      alert("매입단가를 입력해주세요.");
      return;
    }

    const stockPayload: Omit<InvestmentStock, "id" | "createdAt"> = {
      ...selectedStock,
      quantity,
      unitPrice,
      purchaseDate: stockPurchaseDate || null,
      accountType: stockAccountType,
      currency: "KRW",
      memo: stockMemo.trim(),
    };

    try {
      setIsStockSubmitting(true);
      let savedStock: InvestmentStock;

      if (isDemoMode) {
        savedStock = {
          ...stockPayload,
          id: editingStockId || `stock-${selectedStock.symbol}-${Date.now()}`,
          createdAt:
            investmentStocks.find((stock) => stock.id === editingStockId)?.createdAt ??
            new Date().toISOString(),
        };
        setInvestmentStocks((prev) => {
          const next = editingStockId
            ? prev.map((stock) => (stock.id === editingStockId ? savedStock : stock))
            : [savedStock, ...prev];
          writeStoredInvestmentStocks(storageOwnerKey, next);
          return next;
        });
      } else {
        savedStock = editingStockId
          ? await updateInvestmentStock(editingStockId, stockPayload)
          : await createInvestmentStock(stockPayload);
        setInvestmentStocks((prev) =>
          editingStockId
            ? prev.map((stock) => (stock.id === editingStockId ? savedStock : stock))
            : [savedStock, ...prev],
        );
      }

      setSelectedGroupKey(getInvestmentGroupKey(savedStock));
      const holdingSymbols = [
        ...investmentStocksRef.current
          .filter((stock) => stock.id !== savedStock.id)
          .map((stock) => stock.symbol),
        savedStock.symbol,
      ];
      await refreshStockQuotes([selectedStock.symbol], holdingSymbols);

      resetStockForm();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "주식 저장 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsStockSubmitting(false);
    }
  };

  const handleStockDelete = async (stock: InvestmentStock) => {
    const confirmed = await confirm(
      `${stock.name} 보유 기록을 삭제할까요?`,
    );
    if (!confirmed) return;

    try {
      setDeletingStockId(stock.id);
      if (!isDemoMode) {
        await deleteInvestmentStock(stock.id);
      }
      setInvestmentStocks((prev) => {
        const next = prev.filter((item) => item.id !== stock.id);
        if (isDemoMode) writeStoredInvestmentStocks(storageOwnerKey, next);
        return next;
      });

      if (editingStockId === stock.id) {
        resetStockForm();
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : "보유 기록 삭제에 실패했습니다.");
    } finally {
      setDeletingStockId("");
    }
  };

  return {
    stockPurchaseDate,
    setStockPurchaseDate,
    stockQuantity,
    setStockQuantity,
    stockUnitPrice,
    setStockUnitPrice,
    stockAccountType,
    setStockAccountType,
    stockMemo,
    setStockMemo,
    editingStockId,
    isStockSubmitting,
    deletingStockId,
    isStockPanelOpen,
    setIsStockPanelOpen,
    startStockCreate,
    startStockEdit,
    handleStockSubmit,
    handleStockDelete,
  };
}
