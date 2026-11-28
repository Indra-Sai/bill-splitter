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

/** Who owes whom for ONE expense. Each person's shortfall (share - paid) is split
 *  across the people who overpaid (paid - share), in proportion to their overpayment. */
export function expenseOwes(e: Expense): Owe[] {
  const paid: Record<string, number> = {};
  const share: Record<string, number> = {};
  for (const p of e.payers) paid[p.personId] = (paid[p.personId] ?? 0) + c(p.amount);
  for (const s of e.shares) share[s.personId] = (share[s.personId] ?? 0) + c(s.amount);
  const ids = new Set([...Object.keys(paid), ...Object.keys(share)]);
  const cred = [...ids].map((id) => ({ id, v: (paid[id] ?? 0) - (share[id] ?? 0) })).filter((x) => x.v > 0);
  const debt = [...ids].map((id) => ({ id, v: (share[id] ?? 0) - (paid[id] ?? 0) })).filter((x) => x.v > 0);
  const credTotal = cred.reduce((a, x) => a + x.v, 0);
  const out: Owe[] = [];
  for (const d of debt) {
    let left = d.v;
    cred.forEach((cr, i) => {
      const part = i === cred.length - 1 ? left : Math.round((d.v * cr.v) / credTotal);
      const amt = Math.min(part, left);
      left -= amt;
      if (amt > 0) out.push({ from: d.id, to: cr.id, amount: amt / 100 });
    });
  }
  return out;
}
