"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { balances, expenseOwes, fmt, settle } from "@/lib/calc";
import type { Expense, SplitData } from "@/lib/types";
import ExpenseForm from "./ExpenseForm";

export default function SplitApp({ id }: { id: string }) {
  const [data, setData] = useState<SplitData | null>(null);
  const [missing, setMissing] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [adding, setAdding] = useState<Expense | "new" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const addingRef = useRef(adding);
  useEffect(() => { addingRef.current = adding; }, [adding]);

  useEffect(() => {
    const key = new URLSearchParams(location.search).get("key");
    if (key) {
      localStorage.setItem("edit:" + id, key);
      history.replaceState(null, "", location.pathname);
    }
    const t = setTimeout(() => setToken(localStorage.getItem("edit:" + id)), 0);
    return () => clearTimeout(t);
  }, [id]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/splits/${id}`, { cache: "no-store" });
    if (r.status === 404) return setMissing(true);
    if (r.ok && !addingRef.current) setData(await r.json());
  }, [id]);

  useEffect(() => {
    const t0 = setTimeout(load, 0);
    const t = setInterval(load, 8000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [load]);

  async function save(d: SplitData) {
    const r = await fetch(`/api/splits/${id}`, { method: "PUT", headers: { "x-edit-token": token ?? "" }, body: JSON.stringify(d) });
    if (!r.ok) return setMsg((await r.json()).error);
    setMsg("");
    setData(d);
  }

  if (missing) return <main className="p-6">Split not found.</main>;
  if (!data) return <main className="p-6">Loading…</main>;
  const canEdit = !!token;
  const name = (pid: string) => data.people.find((p) => p.id === pid)?.name ?? "?";
  const net = balances(data);
  const transfers = settle(data);
  const shareUrl = location.origin + `/s/${id}`;

  return (
    <main className="mx-auto max-w-3xl p-4 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{data.name}</h1>
        <div className="flex gap-2 flex-wrap">
          <button className="btn2" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => setMsg("View link copied"))}>Copy view link</button>
          {canEdit && <button className="btn2" onClick={() => navigator.clipboard.writeText(`${shareUrl}?key=${token}`).then(() => setMsg("Edit link copied — keep it secret"))}>Copy edit link</button>}
          {canEdit && <button className="btn" onClick={() => setAdding("new")}>+ Add expense</button>}
        </div>
      </header>
      {msg && <p className="text-sm text-blue-600">{msg}</p>}
      {!canEdit && <p className="text-sm text-zinc-500">View-only. Updates appear automatically.</p>}

      {adding && (
        <ExpenseForm people={data.people} initial={adding === "new" ? undefined : adding}
          onCancel={() => setAdding(null)}
          onSave={async (e) => {
            const expenses = adding === "new" ? [...data.expenses, e] : data.expenses.map((x) => (x.id === e.id ? e : x));
            await save({ ...data, expenses });
            setAdding(null);
          }} />
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        {data.people.map((p) => {
          const mine = Object.entries(net).map(([cur, m]) => [cur, m[p.id] ?? 0] as const).filter(([, v]) => v !== 0);
          const owe = transfers.filter((t) => t.from === p.id);
          const get = transfers.filter((t) => t.to === p.id);
          const paid = data.expenses.filter((e) => e.payers.some((x) => x.personId === p.id));
          const involved = data.expenses.filter((e) => e.shares.some((x) => x.personId === p.id));
          return (
            <div key={p.id} className="card">
              <div className="font-semibold text-lg">{p.name}</div>
              {mine.length === 0 && <div className="text-zinc-500">All settled</div>}
              {mine.map(([cur, v]) => (
                <div key={cur} className={v > 0 ? "text-green-600" : "text-red-600"}>
                  {v > 0 ? `Gets back ${fmt(v, cur)}` : `Owes ${fmt(-v, cur)}`}
                </div>
              ))}
              <button className="text-sm text-blue-600 mt-2" onClick={() => setOpen(open === p.id ? null : p.id)}>
                {open === p.id ? "Hide details" : "View details"}
              </button>
              {open === p.id && (
                <div className="mt-3 space-y-3 text-sm">
                  <div>
                    <b>Paid for</b>
                    {paid.length === 0 && <div className="text-zinc-500">Nothing</div>}
                    {paid.map((e) => (
                      <div key={e.id}>{e.title}: paid {fmt(e.payers.find((x) => x.personId === p.id)!.amount, e.currency)} of {fmt(e.amount, e.currency)}
                        <span className="text-zinc-500"> — for {e.shares.map((s) => `${name(s.personId)} (${fmt(s.amount, e.currency)})`).join(", ")}</span></div>
                    ))}
                  </div>
                  <div>
                    <b>Their share</b>
                    {involved.length === 0 && <div className="text-zinc-500">Nothing</div>}
                    {involved.map((e) => (
                      <div key={e.id}>{e.title}: {fmt(e.shares.find((x) => x.personId === p.id)!.amount, e.currency)}
                        <span className="text-zinc-500"> — paid by {e.payers.map((x) => name(x.personId)).join(", ")}</span></div>
                    ))}
                  </div>
                  <div>
                    <b>Per expense</b>
                    {data.expenses.every((e) => !expenseOwes(e).some((o) => o.from === p.id || o.to === p.id)) && <div className="text-zinc-500">Nothing</div>}
                    {data.expenses.flatMap((e) => expenseOwes(e).filter((o) => o.from === p.id || o.to === p.id).map((o, i) => (
                      <div key={e.id + i} className={o.to === p.id ? "text-green-600" : "text-red-600"}>
                        {e.title}: {o.to === p.id ? `${name(o.from)} pays them` : `pays ${name(o.to)}`} {fmt(o.amount, e.currency)}
                      </div>
                    )))}
                  </div>
                  <div>
                    <b>Settlement</b>
                    {owe.length + get.length === 0 && <div className="text-zinc-500">Nothing to settle</div>}
                    {owe.map((t, i) => <div key={i} className="text-red-600">Pays {name(t.to)} {fmt(t.amount, t.currency)}</div>)}
                    {get.map((t, i) => <div key={i} className="text-green-600">{name(t.from)} pays them {fmt(t.amount, t.currency)}</div>)}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-2">Expenses</h2>
        {data.expenses.length === 0 && <p className="text-zinc-500">No expenses yet.</p>}
        <div className="space-y-2">
          {data.expenses.map((e) => (
            <div key={e.id} className="card flex justify-between gap-2">
              <div>
                <div className="font-medium">{e.title} — {fmt(e.amount, e.currency)}</div>
                <div className="text-sm text-zinc-500">Paid by {e.payers.map((p) => name(p.personId)).join(", ")} · split among {e.shares.length}</div>
                <div className="text-sm mt-1">
                  {expenseOwes(e).length === 0 && <span className="text-zinc-500">Nothing owed for this expense</span>}
                  {expenseOwes(e).map((o, i) => (
                    <div key={i}>{name(o.from)} pays {name(o.to)} <b>{fmt(o.amount, e.currency)}</b></div>
                  ))}
                </div>
              </div>
              {canEdit && (
                <div className="flex gap-2 text-sm shrink-0">
                  <button className="text-blue-600" onClick={() => setAdding(e)}>Edit</button>
                  <button className="text-red-600" onClick={() => confirm("Delete this expense?") && save({ ...data, expenses: data.expenses.filter((x) => x.id !== e.id) })}>Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {(canEdit || data.settlementShown) && (
        <section>
          {canEdit && (
            <button className="btn2" onClick={() => save({ ...data, settlementShown: !data.settlementShown })}>
              {data.settlementShown ? "Hide settlement from everyone" : "Settlement (reveal to everyone)"}
            </button>
          )}
          {data.settlementShown && (
            <div className="card mt-2">
              <h2 className="font-semibold mb-2">Settlement: fewest transfers to settle up</h2>
              {transfers.length === 0 && <p className="text-zinc-500">Everyone is settled.</p>}
              {transfers.map((t, i) => (
                <div key={i}>{name(t.from)} → {name(t.to)}: <b>{fmt(t.amount, t.currency)}</b></div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
