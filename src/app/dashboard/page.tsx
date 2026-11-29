"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Item = { id: string; name: string; updatedAt: string; people: number; expenses: number };

export default function Dashboard() {
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    const r = await fetch("/api/my/splits", { cache: "no-store" });
    if (r.status === 401) return router.replace("/login?next=/dashboard");
    setItems((await r.json()).splits);
  }
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function remove(it: Item) {
    if (!confirm(`Delete "${it.name}" and all its expenses? This cannot be undone.`)) return;
    const r = await fetch(`/api/splits/${it.id}`, { method: "DELETE" });
    if (!r.ok) return setMsg((await r.json()).error);
    load();
  }

  async function copy(it: Item) {
    const url = `${location.origin}/s/${it.id}`;
    try { await navigator.clipboard.writeText(url); setMsg(`View link copied for ${it.name}`); }
    catch { setMsg(`Copy this link: ${url}`); }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-widest muted">Dashboard</p>
          <h1 className="text-3xl font-bold tracking-tight">My splits</h1>
          <p className="mt-1 text-sm muted">Open a split to add or edit expenses. Share its view link with friends.</p>
        </div>
        <Link href="/" className="btn">+ New split</Link>
      </header>

      {msg && <p className="link break-all text-sm">{msg}</p>}
      {items === null && <p className="muted">Loading…</p>}

      {items?.length === 0 && (
        <div className="card grid place-items-center gap-3 !py-14 text-center">
          <span className="avatar !h-12 !w-12 !text-xl">₹</span>
          <h2 className="text-lg font-semibold">No splits yet</h2>
          <p className="max-w-sm text-sm muted">Create your first trip or party split. It will show up here so you can edit it from any device.</p>
          <Link href="/" className="btn mt-2">Create a split</Link>
        </div>
      )}

      {items && items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <article key={it.id} className="card flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <div className="avatar">{it.name.slice(0, 1).toUpperCase()}</div>
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold">{it.name}</h2>
                  <p className="text-xs muted">Updated {new Date(it.updatedAt).toLocaleDateString()}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="tile !p-3"><div className="text-xs muted">People</div><div className="text-lg font-bold">{it.people}</div></div>
                <div className="tile !p-3"><div className="text-xs muted">Expenses</div><div className="text-lg font-bold">{it.expenses}</div></div>
              </div>
              <div className="mt-auto flex items-center gap-2 text-sm">
                <Link href={`/s/${it.id}`} className="btn !px-4 !py-1.5">Open &amp; edit</Link>
                <button className="btn2 !py-1.5" onClick={() => copy(it)}>Copy link</button>
                <button className="neg ml-auto text-sm" onClick={() => remove(it)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
