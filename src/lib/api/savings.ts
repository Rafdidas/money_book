import { requireUser, toDataError } from "@/lib/api/session";
import { supabase } from "@/lib/supabase/client";
import type {
  PaymentStatus,
  SavingsAccount,
  SavingsAccountStatus,
  SavingsPayment,
} from "@/types/recurring";

type SavingsAccountPayload = {
  name: string;
  monthly_amount: number;
  payment_day: number;
  start_date: string;
  maturity_date: string | null;
  has_no_maturity: boolean;
  initial_amount: number;
  status?: SavingsAccountStatus;
};

type SavingsPaymentPayload = {
  savings_account_id: string;
  amount: number;
  payment_date: string;
  status?: PaymentStatus;
  paid_at?: string | null;
};

// 시작일은 만든 뒤에 바꾸지 않는다.
type SavingsAccountUpdatePayload = Partial<Omit<SavingsAccountPayload, "start_date">>;

type SavingsPaymentUpdatePayload = Partial<
  Pick<SavingsPayment, "amount" | "payment_date" | "status" | "paid_at">
>;

const getCurrentUserId = async () => (await requireUser()).id;

export const createSavingsAccount = async (payload: SavingsAccountPayload) => {
  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from("savings_accounts")
    .insert({
      user_id: userId,
      ...payload,
    })
    .select()
    .single();

  if (error) throw toDataError(error);

  return data as SavingsAccount;
};

export const createSavingsPayments = async (payloads: SavingsPaymentPayload[]) => {
  if (!payloads.length) return [];

  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from("savings_payments")
    .insert(
      payloads.map((payload) => ({
        user_id: userId,
        status: "scheduled" as PaymentStatus,
        paid_at: null,
        ...payload,
      })),
    )
    .select();

  if (error) throw toDataError(error);

  return (data || []) as SavingsPayment[];
};

export const getSavingsAccounts = async () => {
  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from("savings_accounts")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw toDataError(error);

  return (data || []) as SavingsAccount[];
};

export const getSavingsPaymentsByRange = async (
  from: string,
  to: string,
  options: { includeCancelled?: boolean } = {},
) => {
  const userId = await getCurrentUserId();

  let query = supabase
    .from("savings_payments")
    .select("*")
    .eq("user_id", userId)
    .gte("payment_date", from)
    .lte("payment_date", to)
    .order("payment_date", { ascending: false });

  if (!options.includeCancelled) {
    query = query.neq("status", "cancelled");
  }

  const { data, error } = await query;

  if (error) throw toDataError(error);

  return (data || []) as SavingsPayment[];
};

const PAID_PAGE_SIZE = 1000;

export type SavingsPaidPayment = Pick<
  SavingsPayment,
  "id" | "savings_account_id" | "amount" | "payment_date" | "status" | "created_at"
>;

// 누적액 계산용. 요청당 행 수 상한이 있어 전체 건수만큼 나눠 읽는다.
export const getSavingsPaidPayments = async (to: string) => {
  const userId = await getCurrentUserId();
  const rows: SavingsPaidPayment[] = [];

  while (true) {
    const { data, error, count } = await supabase
      .from("savings_payments")
      .select("id, savings_account_id, amount, payment_date, status, created_at", {
        count: "exact",
      })
      .eq("user_id", userId)
      .neq("status", "cancelled")
      .lte("payment_date", to)
      .order("payment_date", { ascending: true })
      .order("id", { ascending: true })
      .range(rows.length, rows.length + PAID_PAGE_SIZE - 1);

    if (error) throw toDataError(error);

    const page = (data || []) as SavingsPaidPayment[];
    rows.push(...page);
    if (!page.length || (count !== null && rows.length >= count)) return rows;
  }
};

export const updateSavingsAccount = async (
  id: string,
  payload: SavingsAccountUpdatePayload,
) => {
  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from("savings_accounts")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) throw toDataError(error);

  return data as SavingsAccount;
};

export const updateSavingsPayments = async (
  ids: string[],
  payload: SavingsPaymentUpdatePayload,
) => {
  if (!ids.length) return [];

  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from("savings_payments")
    .update(payload)
    .in("id", ids)
    .eq("user_id", userId)
    .select();

  if (error) throw toDataError(error);

  return (data || []) as SavingsPayment[];
};

export const cancelFutureSavingsPayments = async (
  savingsAccountId: string,
  fromDate: string,
) => {
  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from("savings_payments")
    .update({ status: "cancelled" as PaymentStatus })
    .eq("savings_account_id", savingsAccountId)
    .eq("user_id", userId)
    .gte("payment_date", fromDate)
    .select();

  if (error) throw toDataError(error);

  return (data || []) as SavingsPayment[];
};

export const deleteSavingsAccount = async (id: string) => {
  const userId = await getCurrentUserId();

  const { error } = await supabase
    .from("savings_accounts")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) throw toDataError(error);
};
