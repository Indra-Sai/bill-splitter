"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [count, setCount] = useState(3);
  const [names, setNames] = useState<string[]>(["", "", ""]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const setN = (n: number) => {
    const k = Math.max(2, Math.min(50, n || 2));
    setCount(k);
    setNames((p) => Array.from({ length: k }, (_, i) => p[i] ?? ""));
  };

  async function create() {
    setErr("");
    if (!name.trim() || names.some((n) => !n.trim())) return setErr("Fill in the trip name and every person's name.");
    setBusy(true);
    const r = await fetch("/api/splits", { method: "POST", body: JSON.stringify({ name, names }) });
    const j = await r.json();
    if (!r.ok) { setBusy(false); return setErr(j.error); }
    localStorage.setItem("edit:" + j.id, j.editToken);
    router.push(`/s/${j.id}`);
  }

  return (
    <main className="mx-auto max-w-lg p-6">
      <h1 className="text-3xl font-bold mb-1">Trip Bill Splitter</h1>
      <p className="text-zinc-500 mb-6">Split expenses with friends. No payments, just clear numbers.</p>
      <div className="space-y-4 card">
        <label className="block">Trip / party name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Goa 2026" />
        </label>
        <label className="block">Number of people
          <input className="input" type="number" min={2} max={50} value={count} onChange={(e) => setN(+e.target.value)} />
        </label>
        {names.map((n, i) => (
          <input key={i} className="input" placeholder={`Person ${i + 1}`} value={n}
            onChange={(e) => setNames((p) => p.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
        {err && <p className="text-red-600 text-sm">{err}</p>}
        <button className="btn w-full" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create split"}</button>
      </div>
    </main>
  );
}
