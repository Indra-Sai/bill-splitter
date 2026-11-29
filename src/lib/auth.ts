import { cookies } from "next/headers";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { createSession, deleteSession, findAdminById, getSession, type Admin } from "./store";

const COOKIE = "tbs_session";
const DAYS = 30;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function startSession(adminId: string) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + DAYS * 864e5);
  await createSession(sha(token), adminId, expires);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await deleteSession(sha(t));
  jar.delete(COOKIE);
}

export async function currentAdmin(): Promise<Admin | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const s = await getSession(sha(t));
  return s ? findAdminById(s.adminId) : null;
}

export const publicAdmin = (a: Admin) => ({ id: a.id, email: a.email, name: a.name });
