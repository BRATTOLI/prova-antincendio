import { Router, type IRouter } from "express";
import { db, interventiFotoTable, interventiTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { requireAuth, isoDate } from "../lib/middleware";

const router: IRouter = Router();

function formatFoto(f: typeof interventiFotoTable.$inferSelect) {
  return {
    id: f.id,
    interventoId: f.interventoId,
    base64: f.base64,
    descrizione: f.descrizione,
    createdAt: isoDate(f.createdAt)!,
  };
}

// Tutte le foto di una scheda (raggruppabili lato client per interventoId)
router.get("/schede/:id/foto", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "ID non valido" }); return; }
  const rows = await db
    .select({ f: interventiFotoTable })
    .from(interventiFotoTable)
    .innerJoin(interventiTable, eq(interventiFotoTable.interventoId, interventiTable.id))
    .where(eq(interventiTable.schedaId, id))
    .orderBy(asc(interventiFotoTable.createdAt));
  res.json(rows.map(r => formatFoto(r.f)));
});

// Aggiungi foto a un intervento
router.post("/interventi/:id/foto", requireAuth, async (req, res): Promise<void> => {
  const interventoId = Number(req.params.id);
  if (!Number.isFinite(interventoId)) { res.status(400).json({ error: "ID non valido" }); return; }

  const body = req.body as { base64?: unknown; descrizione?: unknown };
  const base64 = typeof body.base64 === "string" ? body.base64.trim() : "";
  const descrizione = typeof body.descrizione === "string" ? body.descrizione : "";

  if (!base64.startsWith("data:image/")) {
    res.status(400).json({ error: "Immagine base64 mancante o non valida" });
    return;
  }
  if (base64.length > 8 * 1024 * 1024) {
    res.status(413).json({ error: "Immagine troppo grande (max ~6MB compressa)" });
    return;
  }

  const [exists] = await db.select({ id: interventiTable.id }).from(interventiTable).where(eq(interventiTable.id, interventoId));
  if (!exists) { res.status(404).json({ error: "Intervento non trovato" }); return; }

  const [row] = await db.insert(interventiFotoTable).values({
    interventoId,
    base64,
    descrizione,
  }).returning();
  res.status(201).json(formatFoto(row));
});

router.delete("/foto/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "ID non valido" }); return; }
  await db.delete(interventiFotoTable).where(eq(interventiFotoTable.id, id));
  res.sendStatus(204);
});

export default router;
