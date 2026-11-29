import { currentAdmin } from "@/lib/auth";
import { createSplit } from "@/lib/store";
import { uid, type SplitData } from "@/lib/types";

export async function POST(req: Request) {
  const b = await req.json();
  const names: string[] = (b.names ?? []).map((n: string) => String(n).trim()).filter(Boolean);
  if (!String(b.name ?? "").trim() || names.length < 2)
    return Response.json({ error: "Need a trip name and at least 2 people" }, { status: 400 });
  const data: SplitData = {
    name: String(b.name).trim().slice(0, 100),
    people: names.slice(0, 50).map((n) => ({ id: uid(), name: n.slice(0, 50) })),
    expenses: [],
  };
  const admin = await currentAdmin();
  const rec = await createSplit(data, admin?.id ?? null);
  return Response.json({ id: rec.id, editToken: rec.editToken });
}
