import { Router, type IRouter } from "express";
import { db, tecniciTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { ListTecniciResponse, CreateTecnicoBody, DeleteTecnicoParams } from "@workspace/api-zod";
import { requireAuth, isoDate } from "../lib/middleware";

const router: IRouter = Router();

function fmt(row: any) {
  return { ...row, createdAt: isoDate(row.createdAt)! };
}

router.get("/tecnici", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select().from(tecniciTable).orderBy(asc(tecniciTable.nome));
  res.json(ListTecniciResponse.parse(rows.map(fmt)));
});

router.post("/tecnici", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateTecnicoBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [row] = await db.insert(tecniciTable).values(parsed.data).returning();
  res.status(201).json(fmt(row));
});

router.delete("/tecnici/:id", requireAuth, async (req, res): Promise<void> => {
  const params = DeleteTecnicoParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  await db.delete(tecniciTable).where(eq(tecniciTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
