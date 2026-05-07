import { Router, type IRouter } from "express";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { db, ricambiTable } from "@workspace/db";
import { requireAuth } from "../lib/middleware";

const router: IRouter = Router();

const RicambioBody = z.object({
  codice: z.string().min(1),
  descrizione: z.string().min(1),
  unita: z.string().default("pz"),
  categoria: z.string().default("GEN"),
  prezzoUnitario: z.union([z.string(), z.number()]).transform(v => String(v)),
  attivo: z.string().optional().default("1"),
});

router.get("/ricambi", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(ricambiTable)
    .orderBy(ricambiTable.categoria, ricambiTable.codice);
  res.json(rows);
});

router.post("/ricambi", requireAuth, async (req, res): Promise<void> => {
  const parsed = RicambioBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    const [r] = await db.insert(ricambiTable).values(parsed.data).returning();
    res.status(201).json(r);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") {
      res.status(409).json({ error: `Codice ricambio "${parsed.data.codice}" già esistente` });
      return;
    }
    throw e;
  }
});

router.patch("/ricambi/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "ID non valido" });
    return;
  }
  const parsed = RicambioBody.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [r] = await db
    .update(ricambiTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(sql`${ricambiTable.id} = ${id}`)
    .returning();
  if (!r) {
    res.status(404).json({ error: "Ricambio non trovato" });
    return;
  }
  res.json(r);
});

router.delete("/ricambi/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "ID non valido" });
    return;
  }
  const [r] = await db
    .delete(ricambiTable)
    .where(sql`${ricambiTable.id} = ${id}`)
    .returning({ id: ricambiTable.id });
  if (!r) {
    res.status(404).json({ error: "Ricambio non trovato" });
    return;
  }
  res.status(204).end();
});

export default router;
