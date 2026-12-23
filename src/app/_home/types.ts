import type { Expense } from "@/types/expense";
import type { SavingsAccountStatus } from "@/types/recurring";

export type ExpenseFormData = Pick<
  Expense,
  "amount" | "category" | "memo" | "date" | "type" | "entry_type"
>;
export type InlineFormMode = "create" | "edit";
export type InlineEntryType = Expense["type"] | "savings" | "investment";

export type SavingsMeta = {
  id: string;
  name: string;
  paymentDay: number;
  maturityDate: string;
  initialAmount: number;
  hasNoMaturity: boolean;
};

export type SavingsAccount = SavingsMeta & {
  source: "legacy" | "new";
  status?: SavingsAccountStatus;
  items: Expense[];
  // 누적액을 읽지 못하면 null
  currentAmount: number | null;
  monthlyPayment: number;
  nextPaymentDate: string;
};

export type FixedExpenseMeta = {
  id: string;
  name: string;
  paymentDay: number;
  endDate: string;
  hasNoEndDate: boolean;
};

export type FixedExpenseAccount = FixedExpenseMeta & {
  source: "legacy" | "new";
  items: Expense[];
  monthlyAmount: number;
  nextPaymentDate: string;
};

export type CategoryExpenseSlice = {
  category: string;
  amount: number;
  percentage: number;
};
