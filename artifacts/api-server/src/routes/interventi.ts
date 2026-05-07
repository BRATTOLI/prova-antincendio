import { Router, type IRouter } from "express";
import { db, interventiTable, schedeManutenzioneTable, clientiTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { ListInterventiResponse } from "@workspace/api-zod";
import { requireAuth, isoDate, dateOnly } from "../lib/middleware";

const router: IRouter = Router();

router.get("/interventi", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select({ i: interventiTable, s: schedeManutenzioneTable, clienteNome: clientiTable.ragioneSociale })
    .from(interventiTable)
    .innerJoin(schedeManutenzioneTable, eq(interventiTable.schedaId, schedeManutenzioneTable.id))
    .leftJoin(clientiTable, eq(schedeManutenzioneTable.clienteId, clientiTable.id))
    .orderBy(desc(schedeManutenzioneTable.data))
    .limit(500);
  const out = rows.map(r => ({
    intervento: {
      ...r.i,
      annoProduzioneSnap: r.i.annoProduzioneSnap ?? null,
      prossimaScadenza: dateOnly(r.i.prossimaScadenza),
      createdAt: isoDate(r.i.createdAt)!,
    },
    scheda: {
      ...r.s,
      clienteNome: r.clienteNome,
      data: dateOnly(r.s.data)!,
      numeroInterventi: 0,
      createdAt: isoDate(r.s.createdAt)!,
    },
  }));
  res.json(ListInterventiResponse.parse(out));
});

export default router;
