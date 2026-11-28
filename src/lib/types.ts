export type Person = { id: string; name: string };
export type Line = { personId: string; amount: number };
export type Expense = {
  id: string;
  title: string;
  amount: number;
  currency: string;
  payers: Line[];
  shares: Line[];
};
export type SplitData = { name: string; people: Person[]; expenses: Expense[]; settlementShown?: boolean };
export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "THB", "SGD"];
export const uid = () => Math.random().toString(36).slice(2, 10);
