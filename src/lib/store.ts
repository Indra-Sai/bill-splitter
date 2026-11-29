import { promises as fs } from "fs";
import path from "path";
import { randomBytes, randomUUID } from "crypto";
import type { SplitData } from "./types";

export type Rec = { id: string; editToken: string; ownerId: string | null; data: SplitData };
export type Admin = { id: string; email: string; name: string; passwordHash: string };
export type SplitSummary = { id: string; name: string; createdAt: string; updatedAt: string; people: number; expenses: number };
type Session = { tokenHash: string; adminId: string; expiresAt: string };

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const useSb = !!(SB_URL && SB_KEY);

const DIR = path.join(process.cwd(), ".data");
const SPLITS_DIR = path.join(DIR, "splits");
const AUTH_FILE = path.join(DIR, "auth.json");

async function sb(table: string, q: string, init?: RequestInit) {
  const r = await fetch(`${SB_URL}/rest/v1/${table}${q}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: SB_KEY!,
      // new-style sb_secret_ keys aren't JWTs, so only send them in apikey
      ...(SB_KEY!.startsWith("eyJ") ? { Authorization: `Bearer ${SB_KEY}` } : {}),
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

const safe = (id: string) => /^[a-zA-Z0-9_-]+$/.test(id);
const j = (v: unknown) => JSON.stringify(v);

/* ---------- local fallback for auth (used only when Supabase env vars are empty) ---------- */
type AuthDb = { admins: Admin[]; sessions: Session[] };
async function readAuth(): Promise<AuthDb> {
  try {
    return JSON.parse(await fs.readFile(AUTH_FILE, "utf8"));
  } catch {
    return { admins: [], sessions: [] };
  }
}
async function writeAuth(a: AuthDb) {
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(AUTH_FILE, j(a));
}

/* ---------- splits ---------- */
type SplitRow = { id: string; edit_token: string; owner_id: string | null; data: SplitData };
const fromRow = (r: SplitRow): Rec => ({ id: r.id, editToken: r.edit_token, ownerId: r.owner_id, data: r.data });

export async function createSplit(data: SplitData, ownerId: string | null): Promise<Rec> {
  const rec: Rec = { id: randomBytes(6).toString("hex"), editToken: randomBytes(12).toString("hex"), ownerId, data };
  if (useSb) {
    await sb("splits", "", {
      method: "POST",
      body: j({ id: rec.id, edit_token: rec.editToken, owner_id: ownerId, name: data.name, data }),
    });
  } else {
    await fs.mkdir(SPLITS_DIR, { recursive: true });
    await fs.writeFile(path.join(SPLITS_DIR, rec.id + ".json"), j(rec));
  }
  return rec;
}

export async function getSplit(id: string): Promise<Rec | null> {
  if (!safe(id)) return null;
  if (useSb) {
    const rows: SplitRow[] = await sb("splits", `?id=eq.${id}&select=id,edit_token,owner_id,data`);
    return rows[0] ? fromRow(rows[0]) : null;
  }
  try {
    return JSON.parse(await fs.readFile(path.join(SPLITS_DIR, id + ".json"), "utf8"));
  } catch {
    return null;
  }
}

export async function saveSplit(rec: Rec) {
  if (useSb) {
    await sb("splits", `?id=eq.${rec.id}`, {
      method: "PATCH",
      body: j({ name: rec.data.name, data: rec.data, owner_id: rec.ownerId, updated_at: new Date().toISOString() }),
    });
  } else {
    await fs.mkdir(SPLITS_DIR, { recursive: true });
    await fs.writeFile(path.join(SPLITS_DIR, rec.id + ".json"), j(rec));
  }
}

export async function deleteSplit(id: string) {
  if (!safe(id)) return;
  if (useSb) await sb("splits", `?id=eq.${id}`, { method: "DELETE" });
  else await fs.rm(path.join(SPLITS_DIR, id + ".json"), { force: true });
}

export async function listSplits(ownerId: string): Promise<SplitSummary[]> {
  const sum = (id: string, d: SplitData, createdAt: string, updatedAt: string): SplitSummary => ({
    id, name: d.name, createdAt, updatedAt, people: d.people.length, expenses: d.expenses.length,
  });
  if (useSb) {
    const rows: { id: string; data: SplitData; created_at: string; updated_at: string }[] = await sb(
      "splits",
      `?owner_id=eq.${ownerId}&select=id,data,created_at,updated_at&order=updated_at.desc`,
    );
    return rows.map((r) => sum(r.id, r.data, r.created_at, r.updated_at));
  }
  let files: string[] = [];
  try { files = await fs.readdir(SPLITS_DIR); } catch {}
  const out: SplitSummary[] = [];
  for (const f of files) {
    const rec: Rec = JSON.parse(await fs.readFile(path.join(SPLITS_DIR, f), "utf8"));
    const st = await fs.stat(path.join(SPLITS_DIR, f));
    if (rec.ownerId === ownerId) out.push(sum(rec.id, rec.data, st.birthtime.toISOString(), st.mtime.toISOString()));
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/* ---------- admins ---------- */
type AdminRow = { id: string; email: string; name: string; password_hash: string };
const adminFrom = (r: AdminRow): Admin => ({ id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash });

export async function createAdmin(email: string, name: string, passwordHash: string): Promise<Admin> {
  if (useSb) {
    const rows: AdminRow[] = await sb("admins", "", { method: "POST", body: j({ email, name, password_hash: passwordHash }) });
    return adminFrom(rows[0]);
  }
  const a = await readAuth();
  const admin: Admin = { id: randomUUID(), email, name, passwordHash };
  a.admins.push(admin);
  await writeAuth(a);
  return admin;
}

export async function findAdminByEmail(email: string): Promise<Admin | null> {
  if (useSb) {
    const rows: AdminRow[] = await sb("admins", `?email=eq.${encodeURIComponent(email)}&select=*`);
    return rows[0] ? adminFrom(rows[0]) : null;
  }
  return (await readAuth()).admins.find((x) => x.email === email) ?? null;
}

export async function findAdminById(id: string): Promise<Admin | null> {
  if (useSb) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const rows: AdminRow[] = await sb("admins", `?id=eq.${id}&select=*`);
    return rows[0] ? adminFrom(rows[0]) : null;
  }
  return (await readAuth()).admins.find((x) => x.id === id) ?? null;
}

/* ---------- sessions ---------- */
export async function createSession(tokenHash: string, adminId: string, expiresAt: Date) {
  if (useSb) {
    await sb("sessions", "", { method: "POST", body: j({ token_hash: tokenHash, admin_id: adminId, expires_at: expiresAt.toISOString() }) });
    return;
  }
  const a = await readAuth();
  a.sessions = a.sessions.filter((s) => new Date(s.expiresAt) > new Date());
  a.sessions.push({ tokenHash, adminId, expiresAt: expiresAt.toISOString() });
  await writeAuth(a);
}

export async function getSession(tokenHash: string): Promise<{ adminId: string } | null> {
  let s: { adminId: string; expiresAt: string } | undefined;
  if (useSb) {
    const rows: { admin_id: string; expires_at: string }[] = await sb("sessions", `?token_hash=eq.${tokenHash}&select=admin_id,expires_at`);
    if (rows[0]) s = { adminId: rows[0].admin_id, expiresAt: rows[0].expires_at };
  } else {
    s = (await readAuth()).sessions.find((x) => x.tokenHash === tokenHash);
  }
  return s && new Date(s.expiresAt) > new Date() ? { adminId: s.adminId } : null;
}

export async function deleteSession(tokenHash: string) {
  if (useSb) {
    await sb("sessions", `?token_hash=eq.${tokenHash}`, { method: "DELETE" });
    return;
  }
  const a = await readAuth();
  a.sessions = a.sessions.filter((s) => s.tokenHash !== tokenHash);
  await writeAuth(a);
}
