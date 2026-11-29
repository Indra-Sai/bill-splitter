import type { Expense, SplitData } from "./types";

const c = (n: number) => Math.round(n * 100);
export const fmt = (n: number, cur: string) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: cur }).format(n);

export type Transfer = { from: string; to: string; amount: number; currency: string };

/** net[currency][personId] = paid - owed (in major units) */
export function balances(d: SplitData) {
  const net: Record<string, Record<string, number>> = {};
  for (const e of d.expenses) {
    const m = (net[e.currency] ??= {});
    for (const p of e.payers) m[p.personId] = (m[p.personId] ?? 0) + c(p.amount);
    for (const s of e.shares) m[s.personId] = (m[s.personId] ?? 0) - c(s.amount);
  }
  for (const m of Object.values(net)) for (const k in m) m[k] /= 100;
  return net;
}

/** Minimum-ish transfers: greedily match largest creditor with largest debtor. */
export function settle(d: SplitData): Transfer[] {
  const out: Transfer[] = [];
  for (const [currency, m] of Object.entries(balances(d))) {
    const cr = Object.entries(m).map(([id, v]) => ({ id, v: c(v) })).filter((x) => x.v > 0);
    const db = Object.entries(m).map(([id, v]) => ({ id, v: -c(v) })).filter((x) => x.v > 0);
    while (cr.length && db.length) {
      cr.sort((a, b) => b.v - a.v);
      db.sort((a, b) => b.v - a.v);
      const t = Math.min(cr[0].v, db[0].v);
      out.push({ from: db[0].id, to: cr[0].id, amount: t / 100, currency });
      cr[0].v -= t;
      db[0].v -= t;
      if (cr[0].v === 0) cr.shift();
      if (db[0].v === 0) db.shift();
    }
  }
  return out;
}

export function splitEqually(total: number, ids: string[]) {
  const t = c(total);
  const base = Math.floor(t / (ids.length || 1));
  let rem = t - base * ids.length;
  return ids.map((personId) => ({ personId, amount: (base + (rem-- > 0 ? 1 : 0)) / 100 }));
}

export const sum = (l: { amount: number }[]) => l.reduce((a, x) => a + c(x.amount), 0) / 100;
export const validExpense = (e: Expense) =>
  e.title.trim() && e.amount > 0 && e.payers.length && e.shares.length &&
  c(sum(e.payers)) === c(e.amount) && c(sum(e.shares)) === c(e.amount);

export type Owe = { from: string; to: string; amount: number };

/** Who owes whom for ONE expense. Whoever owes the most pays the person owed the most first,
 *  then the remainder goes to the next creditor. This keeps the number of payments small.
 *  `order` (people in entry order) breaks ties so results are stable. */
export function expenseOwes(e: Expense, order: string[] = []): Owe[] {
  const paid: Record<string, number> = {};
  const share: Record<string, number> = {};
  for (const p of e.payers) paid[p.personId] = (paid[p.personId] ?? 0) + c(p.amount);
  for (const s of e.shares) share[s.personId] = (share[s.personId] ?? 0) + c(s.amount);
  const ids = new Set([...Object.keys(paid), ...Object.keys(share)]);
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? 1e9 : i; };
  const byBig = (a: { id: string; v: number }, b: { id: string; v: number }) => b.v - a.v || rank(a.id) - rank(b.id);
  const cred = [...ids].map((id) => ({ id, v: (paid[id] ?? 0) - (share[id] ?? 0) })).filter((x) => x.v > 0).sort(byBig);
  const debt = [...ids].map((id) => ({ id, v: (share[id] ?? 0) - (paid[id] ?? 0) })).filter((x) => x.v > 0).sort(byBig);
  const out: Owe[] = [];
  for (const d of debt) {
    while (d.v > 0) {
      cred.sort(byBig);
      const cr = cred[0];
      if (!cr || cr.v <= 0) break;
      const t = Math.min(d.v, cr.v);
      out.push({ from: d.id, to: cr.id, amount: t / 100 });
      d.v -= t;
      cr.v -= t;
    }
  }
  return out;
}

export type LedgerRow = {
  expense: Expense;
  paid: number;
  share: number;
  net: number;
  running: number; // running balance in this expense's currency
  owes: Owe[]; // lines involving this person
};

/** Ledger for one person: paid (credit), share (debit), net, running balance per currency. */
export function ledgerFor(d: SplitData, personId: string): LedgerRow[] {
  const run: Record<string, number> = {};
  const rows: LedgerRow[] = [];
  for (const e of d.expenses) {
    const paid = e.payers.filter((p) => p.personId === personId).reduce((a, x) => a + c(x.amount), 0);
    const share = e.shares.filter((s) => s.personId === personId).reduce((a, x) => a + c(x.amount), 0);
    if (!paid && !share) continue;
    run[e.currency] = (run[e.currency] ?? 0) + paid - share;
    rows.push({
      expense: e,
      paid: paid / 100,
      share: share / 100,
      net: (paid - share) / 100,
      running: run[e.currency] / 100,
      owes: expenseOwes(e, d.people.map((p) => p.id)).filter((o) => o.from === personId || o.to === personId),
    });
  }
  return rows;
}

export type PairLine = { other: string; amount: number; currency: string };

/** Net position of one person against every other person, across all expenses.
 *  amount > 0: that person pays them back to you. amount < 0: you pay them. */
export function pairSummary(d: SplitData, personId: string): PairLine[] {
  const order = d.people.map((p) => p.id);
  const acc: Record<string, number> = {};
  for (const e of d.expenses) {
    for (const o of expenseOwes(e, order)) {
      if (o.to === personId) acc[`${o.from}|${e.currency}`] = (acc[`${o.from}|${e.currency}`] ?? 0) + c(o.amount);
      else if (o.from === personId) acc[`${o.to}|${e.currency}`] = (acc[`${o.to}|${e.currency}`] ?? 0) - c(o.amount);
    }
  }
  return Object.entries(acc)
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => {
      const [other, currency] = k.split("|");
      return { other, currency, amount: v / 100 };
    })
    .sort((a, b) => order.indexOf(a.other) - order.indexOf(b.other));
}
