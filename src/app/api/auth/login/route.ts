import { publicAdmin, startSession, verifyPassword } from "@/lib/auth";
import { findAdminByEmail } from "@/lib/store";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email ?? "").trim().toLowerCase();
  const admin = await findAdminByEmail(email);
  if (!admin || !verifyPassword(String(b.password ?? ""), admin.passwordHash))
    return Response.json({ error: "Wrong email or password" }, { status: 401 });
  await startSession(admin.id);
  return Response.json({ admin: publicAdmin(admin) });
}
