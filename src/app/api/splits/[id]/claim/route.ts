import { currentAdmin } from "@/lib/auth";
import { getSplit, saveSplit } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

/** Attach a split (proved by its edit key) to the signed-in admin's dashboard. */
export async function POST(req: Request, { params }: Ctx) {
  const admin = await currentAdmin();
  if (!admin) return Response.json({ error: "Sign in first" }, { status: 401 });
  const rec = await getSplit((await params).id);
  if (!rec) return Response.json({ error: "Not found" }, { status: 404 });
  if (req.headers.get("x-edit-token") !== rec.editToken) return Response.json({ error: "Wrong edit key" }, { status: 403 });
  if (rec.ownerId && rec.ownerId !== admin.id) return Response.json({ error: "Already owned by another account" }, { status: 409 });
  rec.ownerId = admin.id;
  await saveSplit(rec);
  return Response.json({ ok: true });
}
