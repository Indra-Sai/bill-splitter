"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { balances, expenseOwes, fmt, ledgerFor, pairSummary, settle } from "@/lib/calc";
import type { Expense, SplitData } from "@/lib/types";
import { useRouter } from "next/navigation";
import ExpenseForm from "./ExpenseForm";

const sgn = (v: number) => (v > 0 ? "pos" : v < 0 ? "neg" : "muted");

export default function SplitApp({ id }: { id: string }) {
  const [data, setData] = useState<SplitData | null>(null);
  const [missing, setMissing] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [adding, setAdding] = useState<Expense | "new" | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [owner, setOwner] = useState(false);
  const [shown, setShown] = useState<string | null>(null);
  const router = useRouter();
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
    if (r.ok && !addingRef.current) {
      const j = await r.json();
      setData(j.data);
      setOwner(j.isOwner);
      if (j.editToken) setToken((t) => t ?? j.editToken);
    }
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
  async function copy(text: string, note: string) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // clipboard API is unavailable on non-HTTPS pages; fall back to a hidden textarea
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand("copy"); } catch {}
      ta.remove();
    }
    setShown(text);
    setMsg(ok ? note : "Couldn't copy automatically. Select and copy the link below.");
  }

  async function claim() {
    const r = await fetch(`/api/splits/${id}/claim`, { method: "POST", headers: { "x-edit-token": token ?? "" } });
    if (r.status === 401) return router.push(`/login?next=/s/${id}`);
    if (!r.ok) return setMsg((await r.json()).error);
    setMsg("Saved to your dashboard.");
    load();
  }

  if (missing) return <main className="p-10 text-center muted">Split not found.</main>;
  if (!data) return <main className="p-10 text-center muted">Loading…</main>;

  const canEdit = !!token;
  const name = (pid: string) => data.people.find((p) => p.id === pid)?.name ?? "?";
  const net = balances(data);
  const transfers = settle(data);
  const shareUrl = location.origin + `/s/${id}`;
  const totals: Record<string, number> = {};
  data.expenses.forEach((e) => (totals[e.currency] = (totals[e.currency] ?? 0) + e.amount));
  const selId = sel ?? data.people[0]?.id;
  const rows = selId ? ledgerFor(data, selId) : [];
  const curs = [...new Set(rows.map((r) => r.expense.currency))];
  const sumBy = (cur: string, k: "paid" | "share") => rows.filter((r) => r.expense.currency === cur).reduce((a, r) => a + r[k], 0);

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest muted">Trip ledger</p>
          <h1 className="text-3xl font-bold tracking-tight">{data.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn2" onClick={() => copy(shareUrl, "View link copied")}>Copy view link</button>
          {canEdit && <button className="btn2" onClick={() => copy(`${shareUrl}?key=${token}`, "Edit link copied. Keep it secret.")}>Copy edit link</button>}
          {canEdit && !owner && <button className="btn2" onClick={claim}>Save to my dashboard</button>}
          {canEdit && <button className="btn" onClick={() => setAdding("new")}>+ Add expense</button>}
        </div>
      </header>
      {msg && <p className="text-sm link">{msg}</p>}
      {shown && <input readOnly className="input" value={shown} onFocus={(e) => e.target.select()} />}
      {!canEdit && <p className="text-sm muted">View-only. This page updates automatically.</p>}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="tile"><div className="text-xs muted">Total spent</div>
          <div className="text-xl font-bold">{Object.keys(totals).length ? Object.entries(totals).map(([c, v]) => fmt(v, c)).join(" · ") : "–"}</div></div>
        <div className="tile"><div className="text-xs muted">Expenses</div><div className="text-xl font-bold">{data.expenses.length}</div></div>
        <div className="tile col-span-2 sm:col-span-1"><div className="text-xs muted">People</div><div className="text-xl font-bold">{data.people.length}</div></div>
      </section>

      {adding && (
        <ExpenseForm people={data.people} initial={adding === "new" ? undefined : adding}
          onCancel={() => setAdding(null)}
          onSave={async (e) => {
            const expenses = adding === "new" ? [...data.expenses, e] : data.expenses.map((x) => (x.id === e.id ? e : x));
            await save({ ...data, expenses });
            setAdding(null);
          }} />
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Balances</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.people.map((p) => {
            const mine = Object.entries(net).map(([cur, m]) => [cur, m[p.id] ?? 0] as const).filter(([, v]) => v !== 0);
            return (
              <button key={p.id} onClick={() => { setSel(p.id); document.getElementById("ledger")?.scrollIntoView({ behavior: "smooth" }); }}
                className={`card text-left transition hover:-translate-y-0.5 ${selId === p.id ? "ring-2 ring-[var(--accent)]" : ""}`}>
                <div className="flex items-center gap-3">
                  <div className="avatar">{p.name.slice(0, 1).toUpperCase()}</div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{p.name}</div>
                    {mine.length === 0 && <div className="text-sm muted">Settled</div>}
                    {mine.map(([cur, v]) => (
                      <div key={cur} className={`text-sm font-medium ${sgn(v)}`}>{v > 0 ? `Gets back ${fmt(v, cur)}` : `Owes ${fmt(-v, cur)}`}</div>
                    ))}
                  </div>
                </div>
                <div className="mt-2 text-xs link">View ledger →</div>
              </button>
            );
          })}
        </div>
      </section>

      <section id="ledger" className="card">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-lg font-semibold">Ledger</h2>
          {data.people.map((p) => (
            <button key={p.id} className="pill" data-on={selId === p.id} onClick={() => setSel(p.id)}>{p.name}</button>
          ))}
        </div>
        {rows.length === 0 ? <p className="muted">{selId && name(selId)} is not part of any expense yet.</p> : (
          <div className="overflow-x-auto">
            <table className="ledger">
              <thead><tr><th>Expense</th><th>Paid</th><th>Share</th><th>Net</th><th>Balance</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.expense.id}>
                    <td>
                      <div className="font-medium">{r.expense.title}</div>
                      <div className="text-xs muted">Total {fmt(r.expense.amount, r.expense.currency)} · paid by {r.expense.payers.map((p) => name(p.personId)).join(", ")}</div>
                      {r.owes.map((o, i) => (
                        <div key={i} className={`text-xs ${o.from === selId ? "neg" : "pos"}`}>
                          {o.from === selId ? `Pays ${name(o.to)} ${fmt(o.amount, r.expense.currency)}` : `${name(o.from)} pays them ${fmt(o.amount, r.expense.currency)}`}
                        </div>
                      ))}
                    </td>
                    <td>{r.paid ? fmt(r.paid, r.expense.currency) : "–"}</td>
                    <td>{r.share ? fmt(r.share, r.expense.currency) : "–"}</td>
                    <td className={sgn(r.net)}>{r.net > 0 ? "+" : ""}{fmt(r.net, r.expense.currency)}</td>
                    <td className={`font-medium ${sgn(r.running)}`}>{fmt(r.running, r.expense.currency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {curs.map((cur) => {
                  const p = sumBy(cur, "paid"), s = sumBy(cur, "share"), n = Math.round((p - s) * 100) / 100;
                  return (
                    <tr key={cur}>
                      <td>Total ({cur})</td><td>{fmt(p, cur)}</td><td>{fmt(s, cur)}</td>
                      <td className={sgn(n)}>{n > 0 ? "+" : ""}{fmt(n, cur)}</td>
                      <td className={sgn(n)}>{n > 0 ? "Gets back" : n < 0 ? "Owes" : "Settled"}</td>
                    </tr>
                  );
                })}
              </tfoot>
            </table>
          </div>
        )}
        {selId && (() => {
          const lines = pairSummary(data, selId);
          const netBy: Record<string, number> = {};
          lines.forEach((l) => (netBy[l.currency] = (netBy[l.currency] ?? 0) + l.amount));
          return (
            <div className="mt-6">
              <h3 className="mb-1 font-semibold">Summary for {name(selId)}</h3>
              <p className="mb-3 text-sm muted">Combined across all expenses. Positive means they get that amount, negative means they pay it.</p>
              {lines.length === 0 ? <p className="muted">Nothing to pay or receive.</p> : (
                <table className="ledger">
                  <thead><tr><th>Person</th><th>Amount</th><th>What it means</th></tr></thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.other + l.currency}>
                        <td className="font-medium">{name(l.other)}</td>
                        <td className={`font-semibold ${sgn(l.amount)}`}>{l.amount > 0 ? "+" : "−"}{fmt(Math.abs(l.amount), l.currency)}</td>
                        <td className="muted">{l.amount > 0 ? `${name(l.other)} pays ${name(selId)}` : `${name(selId)} pays ${name(l.other)}`}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    {Object.entries(netBy).map(([cur, v]) => (
                      <tr key={cur}>
                        <td>Net ({cur})</td>
                        <td className={sgn(v)}>{v > 0 ? "+" : v < 0 ? "−" : ""}{fmt(Math.abs(v), cur)}</td>
                        <td className="muted">{v > 0 ? "Gets back in total" : v < 0 ? "Pays out in total" : "Settled"}</td>
                      </tr>
                    ))}
                  </tfoot>
                </table>
              )}
            </div>
          );
        })()}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">All expenses</h2>
        {data.expenses.length === 0 && <p className="muted">No expenses yet.</p>}
        <div className="space-y-3">
          {data.expenses.map((e) => (
            <div key={e.id} className="card flex flex-wrap justify-between gap-3">
              <div>
                <div className="font-semibold">{e.title} <span className="muted font-normal">· {fmt(e.amount, e.currency)}</span></div>
                <div className="text-sm muted">Paid by {e.payers.map((p) => `${name(p.personId)} (${fmt(p.amount, e.currency)})`).join(", ")}</div>
                <div className="text-sm muted">Split: {e.shares.map((s) => `${name(s.personId)} ${fmt(s.amount, e.currency)}`).join(", ")}</div>
                <div className="mt-1 text-sm">
                  {expenseOwes(e, data.people.map((p) => p.id)).length === 0 && <span className="muted">Nothing owed for this expense</span>}
                  {expenseOwes(e, data.people.map((p) => p.id)).map((o, i) => (
                    <div key={i}>{name(o.from)} <span className="muted">pays</span> {name(o.to)} <b>{fmt(o.amount, e.currency)}</b></div>
                  ))}
                </div>
              </div>
              {canEdit && (
                <div className="flex shrink-0 gap-3 text-sm">
                  <button className="link" onClick={() => setAdding(e)}>Edit</button>
                  <button className="neg" onClick={() => confirm("Delete this expense?") && save({ ...data, expenses: data.expenses.filter((x) => x.id !== e.id) })}>Delete</button>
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
            <div className="card mt-3">
              <h2 className="mb-2 text-lg font-semibold">Settlement</h2>
              <p className="mb-3 text-sm muted">The fewest payments that clear everyone&apos;s balance.</p>
              {transfers.length === 0 && <p className="muted">Everyone is settled.</p>}
              <div className="space-y-2">
                {transfers.map((t, i) => (
                  <div key={i} className="flex items-center justify-between rounded-xl border px-3 py-2" style={{ borderColor: "var(--border)", background: "var(--row)" }}>
                    <span><b>{name(t.from)}</b> <span className="muted">pays</span> <b>{name(t.to)}</b></span>
                    <b>{fmt(t.amount, t.currency)}</b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
