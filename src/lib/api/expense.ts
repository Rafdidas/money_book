import { fetchAllRows } from "@/lib/api/pagination";
import { requireUser, toDataError } from "@/lib/api/session";
import { supabase } from '../supabase/client';
import type { Expense, ExpenseEntryType } from '@/types/expense';

export type ExpensePayload = {
  amount: number;
  type: 'income' | 'expense';
  entry_type: ExpenseEntryType | null;
  category: string;
  memo: string;
  date: string;
};

export const createExpense = async ({
  amount,
  type,
  entry_type,
  category,
  memo,
  date,
}: ExpensePayload) => {
  const user = await requireUser();

  const { data, error } = await supabase.from('expenses').insert([
    {
      user_id: user.id,
      amount,
      type,
      entry_type,
      category,
      memo,
      date,
    },
  ])
  .select();

  if (error) throw toDataError(error);

  return data;
};

export const createExpenses = async (payloads: ExpensePayload[]) => {
  if (!payloads.length) return [];

  const user = await requireUser();

  const { data, error } = await supabase.from('expenses').insert(
    payloads.map((payload) => ({
      user_id: user.id,
      ...payload,
    })),
  )
  .select();

  if (error) throw toDataError(error);

  return data;
};

export const getExpenses = async (userId?: string) => {
  let resolvedUserId = userId;

  if (!resolvedUserId) {
    resolvedUserId = (await requireUser()).id;
  }

  return fetchAllRows<Expense>((start, end, count) =>
    supabase
      .from('expenses')
      .select('*', { count })
      .eq('user_id', resolvedUserId)
      .order('date', { ascending: false })
      .order('id', { ascending: true })
      .range(start, end),
  );
};

export const getExpensesByYear = async (year: number, userId?: string) => {
  let resolvedUserId = userId;

  if (!resolvedUserId) {
    resolvedUserId = (await requireUser()).id;
  }

  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  return fetchAllRows<Expense>((start, end, count) =>
    supabase
      .from('expenses')
      .select('*', { count })
      .eq('user_id', resolvedUserId)
      .gte('date', from)
      .lte('date', to)
      .order('date', { ascending: false })
      .order('id', { ascending: true })
      .range(start, end),
  );
};

export const getExpensesByRange = async (
  from: string,
  to: string,
  userId?: string,
) => {
  let resolvedUserId = userId;

  if (!resolvedUserId) {
    resolvedUserId = (await requireUser()).id;
  }

  return fetchAllRows<Expense>((start, end, count) =>
    supabase
      .from('expenses')
      .select('*', { count })
      .eq('user_id', resolvedUserId)
      .gte('date', from)
      .lte('date', to)
      .order('date', { ascending: false })
      .order('id', { ascending: true })
      .range(start, end),
  );
};

export const deleteExpense = async (id: string) => {
  const user = await requireUser();

  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) throw toDataError(error);
};

export const deleteExpenses = async (ids: string[]) => {
  if (!ids.length) return;

  const user = await requireUser();

  const { error } = await supabase
    .from('expenses')
    .delete()
    .in('id', ids)
    .eq('user_id', user.id);

  if (error) throw toDataError(error);
};

export const updateExpense = async (id: string, payload: ExpensePayload) => {
  const user = await requireUser();

  const { error } = await supabase
    .from('expenses')
    .update(payload)
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) throw toDataError(error);
};
