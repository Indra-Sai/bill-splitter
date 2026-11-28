import { getSplit, saveSplit } from "@/lib/store";
import type { SplitData } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const rec = await getSplit((await params).id);
  if (!rec) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(rec.data, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: Request, { params }: Ctx) {
  const rec = await getSplit((await params).id);
  if (!rec) return Response.json({ error: "Not found" }, { status: 404 });
  if (req.headers.get("x-edit-token") !== rec.editToken)
    return Response.json({ error: "Wrong edit key" }, { status: 403 });
  const d = (await req.json()) as SplitData;
  if (!d || !Array.isArray(d.people) || !Array.isArray(d.expenses) || typeof d.name !== "string")
    return Response.json({ error: "Bad data" }, { status: 400 });
  rec.data = d;
  await saveSplit(rec);
  return Response.json(d);
}
