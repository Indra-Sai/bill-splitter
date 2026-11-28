"use client";
import { useState } from "react";
import { splitEqually, sum, validExpense } from "@/lib/calc";
import { CURRENCIES, uid, type Expense, type Person } from "@/lib/types";

export default function ExpenseForm({ people, initial, onSave, onCancel }: {
  people: Person[]; initial?: Expense; onSave: (e: Expense) => void; onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? "INR");
  const [payers, setPayers] = useState<Record<string, string>>(
    Object.fromEntries((initial?.payers ?? []).map((p) => [p.personId, String(p.amount)])));
  const [inSplit, setInSplit] = useState<string[]>(initial?.shares.map((s) => s.personId) ?? []);
  const [shares, setShares] = useState<Record<string, string> | null>(
    initial ? Object.fromEntries(initial.shares.map((s) => [s.personId, String(s.amount)])) : null);
  const [err, setErr] = useState("");

  const total = parseFloat(amount) || 0;
  const payerIds = Object.keys(payers);
  const payerAmt = (id: string) => (payerIds.length === 1 ? total : parseFloat(payers[id]) || 0);
  const payerLines = payerIds.map((id) => ({ personId: id, amount: payerAmt(id) }));
  const shareLines = shares ? Object.entries(shares).map(([personId, a]) => ({ personId, amount: parseFloat(a) || 0 })) : [];
  const diff = (a: number, b: number) => Math.abs(a - b) > 0.005;

  function proceed() {
    if (!title.trim() || total <= 0) return setErr("Enter a title and amount.");
    if (!payerIds.length) return setErr("Pick who paid.");
    if (payerIds.length > 1 && diff(sum(payerLines), total)) return setErr(`Payer amounts add to ${sum(payerLines)}, not ${total}.`);
    if (!inSplit.length) return setErr("Pick who is in the split.");
    setErr("");
    const eq = splitEqually(total, inSplit);
    setShares(Object.fromEntries(eq.map((l) => [l.personId, String(l.amount)])));
  }

  function save() {
    const e: Expense = { id: initial?.id ?? uid(), title: title.trim(), amount: total, currency, payers: payerLines, shares: shareLines };
    if (!validExpense(e)) return setErr("Shares must add up to the total.");
    onSave(e);
  }

  return (
    <div className="card space-y-3">
      <h2 className="font-semibold">{initial ? "Edit" : "New"} expense</h2>
      <div className="flex gap-2">
        <input className="input" placeholder="Title (Dinner)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="input w-32" type="number" min="0" placeholder="Amount" value={amount} onChange={(e) => { setAmount(e.target.value); setShares(null); }} />
        <select className="input w-24" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      <div>
        <b className="text-sm">Paid by</b>
        <div className="grid grid-cols-2 gap-1">
          {people.map((p) => (
            <label key={p.id} className="flex items-center gap-2">
              <input type="checkbox" checked={p.id in payers} onChange={() => { setShares(null); setPayers((s) => { const n = { ...s }; if (p.id in n) delete n[p.id]; else n[p.id] = ""; return n; }); }} />
              <span className="flex-1">{p.name}</span>
              {p.id in payers && payerIds.length > 1 && (
                <input className="input !mt-0 !w-24" type="number" placeholder="amt" value={payers[p.id]} onChange={(e) => { setShares(null); setPayers((s) => ({ ...s, [p.id]: e.target.value })); }} />
              )}
            </label>
          ))}
        </div>
        {payerIds.length > 1 && diff(sum(payerLines), total) && <p className="text-amber-600 text-sm">Payer amounts total {sum(payerLines)} ≠ {total}</p>}
      </div>

      <div>
        <div className="flex items-center gap-3"><b className="text-sm">Split between</b>
          <button className="text-blue-600 text-sm" onClick={() => { setShares(null); setInSplit(people.map((p) => p.id)); }}>Select all</button>
          <button className="text-blue-600 text-sm" onClick={() => { setShares(null); setInSplit([]); }}>Clear</button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {people.map((p) => (
            <label key={p.id} className="flex items-center gap-2">
              <input type="checkbox" checked={inSplit.includes(p.id)} onChange={() => { setShares(null); setInSplit((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id])); }} />{p.name}
            </label>
          ))}
        </div>
      </div>

      {!shares && <button className="btn" onClick={proceed}>Proceed (split equally)</button>}
      {shares && (
        <div>
          <b className="text-sm">Each person&apos;s share (editable)</b>
          {Object.keys(shares).map((id) => (
            <div key={id} className="flex items-center gap-2 mt-1">
              <span className="flex-1">{people.find((p) => p.id === id)?.name}</span>
              <input className="input !mt-0 !w-28" type="number" value={shares[id]} onChange={(e) => setShares((s) => ({ ...s!, [id]: e.target.value }))} />
            </div>
          ))}
          {diff(sum(shareLines), total) && <p className="text-amber-600 text-sm mt-1">Shares total {sum(shareLines)} but expense is {total} (difference {(total - sum(shareLines)).toFixed(2)})</p>}
          <button className="btn mt-3" onClick={save}>Save expense</button>
        </div>
      )}
      {err && <p className="text-red-600 text-sm">{err}</p>}
      <button className="btn2" onClick={onCancel}>Cancel</button>
    </div>
  );
}
