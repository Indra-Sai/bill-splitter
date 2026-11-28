import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import type { SplitData } from "./types";

export type Rec = { id: string; editToken: string; data: SplitData };

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const DIR = path.join(process.cwd(), ".data");

async function sb(pathq: string, init?: RequestInit) {
  const r = await fetch(`${SB_URL}/rest/v1/splits${pathq}`, {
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

export async function createSplit(data: SplitData): Promise<Rec> {
  const rec = { id: randomBytes(6).toString("hex"), editToken: randomBytes(12).toString("hex"), data };
  if (SB_URL && SB_KEY) {
    await sb("", { method: "POST", body: JSON.stringify({ id: rec.id, edit_token: rec.editToken, data }) });
  } else {
    await fs.mkdir(DIR, { recursive: true });
    await fs.writeFile(path.join(DIR, rec.id + ".json"), JSON.stringify(rec));
  }
  return rec;
}

export async function getSplit(id: string): Promise<Rec | null> {
  if (!safe(id)) return null;
  if (SB_URL && SB_KEY) {
    const rows = await sb(`?id=eq.${id}&select=id,edit_token,data`);
    return rows[0] ? { id, editToken: rows[0].edit_token, data: rows[0].data } : null;
  }
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, id + ".json"), "utf8"));
  } catch {
    return null;
  }
}

export async function saveSplit(rec: Rec) {
  if (SB_URL && SB_KEY) {
    await sb(`?id=eq.${rec.id}`, { method: "PATCH", body: JSON.stringify({ data: rec.data }) });
  } else {
    await fs.writeFile(path.join(DIR, rec.id + ".json"), JSON.stringify(rec));
  }
}
