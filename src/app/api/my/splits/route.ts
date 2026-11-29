import { currentAdmin } from "@/lib/auth";
import { listSplits } from "@/lib/store";

export async function GET() {
  const a = await currentAdmin();
  if (!a) return Response.json({ error: "Not signed in" }, { status: 401 });
  return Response.json({ splits: await listSplits(a.id) }, { headers: { "Cache-Control": "no-store" } });
}
