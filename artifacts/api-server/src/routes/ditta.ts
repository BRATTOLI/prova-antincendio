import { Router, type IRouter } from "express";
import { db, dittaTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { GetDittaResponse, UpdateDittaBody } from "@workspace/api-zod";
import { requireAuth, isoDate } from "../lib/middleware";

const router: IRouter = Router();

function fmt(row: any) {
  return { ...row, updatedAt: isoDate(row.updatedAt)! };
}

router.get("/ditta", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select().from(dittaTable).where(eq(dittaTable.id, 1));
  if (rows.length === 0) {
    const [row] = await db.insert(dittaTable).values({ id: 1 }).returning();
    res.json(GetDittaResponse.parse(fmt(row)));
    return;
  }
  res.json(GetDittaResponse.parse(fmt(rows[0])));
});

const MAX_TIMBRO_BYTES = 1_600_000;
const TIMBRO_PREFIX_RE = /^data:image\/(png|jpe?g|webp);base64,/i;

router.put("/ditta", requireAuth, async (req, res): Promise<void> => {
  const parsed = UpdateDittaBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const t = parsed.data.timbroBase64;
  if (typeof t === "string" && t.length > 0) {
    if (!TIMBRO_PREFIX_RE.test(t)) {
      res.status(400).json({ error: "timbroBase64 must be data:image/(png|jpg|webp);base64,..." });
      return;
    }
    if (t.length > MAX_TIMBRO_BYTES) {
      res.status(413).json({ error: `timbroBase64 too large (max ${MAX_TIMBRO_BYTES} chars)` });
      return;
    }
  }
  const exists = await db.select({ id: dittaTable.id }).from(dittaTable).where(eq(dittaTable.id, 1));
  if (exists.length === 0) {
    const [row] = await db.insert(dittaTable).values({ id: 1, ...parsed.data }).returning();
    res.json(GetDittaResponse.parse(fmt(row)));
    return;
  }
  const [row] = await db
    .update(dittaTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(dittaTable.id, 1))
    .returning();
  res.json(GetDittaResponse.parse(fmt(row)));
});

export default router;
