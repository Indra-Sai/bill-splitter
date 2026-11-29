import { currentAdmin, publicAdmin } from "@/lib/auth";

export async function GET() {
  const a = await currentAdmin();
  return Response.json({ admin: a ? publicAdmin(a) : null }, { headers: { "Cache-Control": "no-store" } });
}
