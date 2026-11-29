"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

const perks = [
  ["All your splits in one place", "Every trip and party on a single dashboard."],
  ["Edit from any device", "Sign in anywhere, no edit link to keep track of."],
  ["Friends stay view-only", "Share the view link; only you can change anything."],
];

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify({ name, email, password }) });
    const j = await r.json();
    if (!r.ok) {
      setBusy(false);
      return setErr(j.error);
    }
    const next = new URLSearchParams(location.search).get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-4.5rem)] max-w-5xl items-center gap-10 px-5 py-10 md:grid-cols-2">
      <section className="hidden md:block">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest muted">Admin area</p>
        <h1 className="mb-4 text-4xl font-bold leading-tight tracking-tight">
          Run every trip&apos;s expenses <span className="link">from one dashboard.</span>
        </h1>
        <p className="muted mb-8 max-w-md">Create splits, add expenses, and share a live view-only link with your group.</p>
        <ul className="space-y-4">
          {perks.map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <span className="avatar !h-8 !w-8 !text-sm">✓</span>
              <span><b className="block">{t}</b><span className="text-sm muted">{d}</span></span>
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={submit} className="card w-full max-w-md space-y-4 !p-7 md:justify-self-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <p className="text-sm muted">{mode === "login" ? "Sign in to open your dashboard." : "It takes a few seconds."}</p>
        </div>
        {mode === "register" && (
          <label className="block text-sm font-medium">Your name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Indra" />
          </label>
        )}
        <label className="block text-sm font-medium">Email
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
        </label>
        <label className="block text-sm font-medium">Password
          <input className="input" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? "At least 8 characters" : "Your password"} />
        </label>
        {err && <p className="neg rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--neg)" }}>{err}</p>}
        <button className="btn w-full !py-2.5" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        <p className="text-center text-sm muted">
          {mode === "login" ? "New here? " : "Already have an account? "}
          <button type="button" className="link" onClick={() => { setErr(""); setMode(mode === "login" ? "register" : "login"); }}>
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </form>
    </main>
  );
}
