import { currentAdmin } from "@/lib/auth";
import { deleteSplit, getSplit, saveSplit } from "@/lib/store";
import type { SplitData } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const rec = await getSplit((await params).id);
  if (!rec) return Response.json({ error: "Not found" }, { status: 404 });
  const admin = await currentAdmin();
  const isOwner = !!admin && rec.ownerId === admin.id;
  // The edit key is only ever sent to the signed-in owner.
  return Response.json(
    { data: rec.data, isOwner, editToken: isOwner ? rec.editToken : undefined },
    { headers: { "Cache-Control": "no-store" } },
  );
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

export async function DELETE(_: Request, { params }: Ctx) {
  const rec = await getSplit((await params).id);
  if (!rec) return Response.json({ error: "Not found" }, { status: 404 });
  const admin = await currentAdmin();
  if (!admin || rec.ownerId !== admin.id) return Response.json({ error: "Only the owner can delete" }, { status: 403 });
  await deleteSplit(rec.id);
  return Response.json({ ok: true });
}
