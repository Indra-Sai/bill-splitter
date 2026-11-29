import { hashPassword, publicAdmin, startSession } from "@/lib/auth";
import { createAdmin, findAdminByEmail } from "@/lib/store";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  const name = String(b.name ?? "").trim().slice(0, 60);
  if (!/^\S+@\S+\.\S+$/.test(email)) return Response.json({ error: "Enter a valid email" }, { status: 400 });
  if (password.length < 8) return Response.json({ error: "Password must be at least 8 characters" }, { status: 400 });
  if (await findAdminByEmail(email)) return Response.json({ error: "An account with this email already exists" }, { status: 409 });
  const admin = await createAdmin(email, name, hashPassword(password));
  await startSession(admin.id);
  return Response.json({ admin: publicAdmin(admin) });
}
