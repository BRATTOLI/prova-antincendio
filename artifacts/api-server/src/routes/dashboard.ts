import { Router, type IRouter } from "express";
import {
  db, clientiTable, presidiTable, schedeManutenzioneTable,
} from "@workspace/db";
import { eq, lt, lte, gte, and, sql, desc } from "drizzle-orm";
import { GetDashboardStatsResponse } from "@workspace/api-zod";
import { requireAuth, isoDate, dateOnly } from "../lib/middleware";

const router: IRouter = Router();

router.get("/dashboard/stats", requireAuth, async (_req, res): Promise<void> => {
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const in90 = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
  const in365 = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
  const annoCorrente = new Date().getFullYear();

  const [{ count: totaleClienti }] = await db.select({ count: sql<number>`count(*)::int` }).from(clientiTable);
  const [{ count: totalePresidi }] = await db.select({ count: sql<number>`count(*)::int` }).from(presidiTable);
  const [{ count: totaleSchede }] = await db.select({ count: sql<number>`count(*)::int` }).from(schedeManutenzioneTable);

  const [{ count: presidiScaduti }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .where(lt(presidiTable.prossimaScadenza, today));

  const [{ count: presidiInScadenza30 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .where(and(gte(presidiTable.prossimaScadenza, today), lte(presidiTable.prossimaScadenza, in30)));

  const [{ count: presidiInScadenza90 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .where(and(gte(presidiTable.prossimaScadenza, today), lte(presidiTable.prossimaScadenza, in90)));

  const [{ count: presidiInScadenza365 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .where(and(gte(presidiTable.prossimaScadenza, today), lte(presidiTable.prossimaScadenza, in365)));

  const [{ count: estintoriFuoriVita }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .where(and(eq(presidiTable.tipo, "EST"), lte(presidiTable.annoProduzione, annoCorrente - 18)));

  const [{ count: estintoriUltimoAnno }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .where(and(eq(presidiTable.tipo, "EST"), eq(presidiTable.annoProduzione, annoCorrente - 17)));

  const [{ count: clientiCpiInScadenza }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(clientiTable)
    .where(and(gte(clientiTable.cpiScadenza, today), lte(clientiTable.cpiScadenza, in365)));

  const ultimeRows = await db
    .select({
      s: schedeManutenzioneTable,
      clienteNome: clientiTable.ragioneSociale,
      n: sql<number>`(SELECT COUNT(*)::int FROM interventi WHERE interventi.scheda_id = schede_manutenzione.id)`,
    })
    .from(schedeManutenzioneTable)
    .leftJoin(clientiTable, eq(schedeManutenzioneTable.clienteId, clientiTable.id))
    .orderBy(desc(schedeManutenzioneTable.data), desc(schedeManutenzioneTable.createdAt))
    .limit(5);

  const ultimeSchede = ultimeRows.map(r => ({
    ...r.s,
    clienteNome: r.clienteNome,
    data: dateOnly(r.s.data)!,
    numeroInterventi: r.n,
    createdAt: isoDate(r.s.createdAt)!,
    firmaClienteData: isoDate(r.s.firmaClienteData),
  }));

  const tipoRows = await db
    .select({ tipo: presidiTable.tipo, count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .groupBy(presidiTable.tipo);

  res.json(GetDashboardStatsResponse.parse({
    totaleClienti, totalePresidi, totaleSchede,
    presidiScaduti, presidiInScadenza30, presidiInScadenza90, presidiInScadenza365,
    estintoriFuoriVita, estintoriUltimoAnno, clientiCpiInScadenza,
    ultimeSchede, presidiPerTipo: tipoRows,
  }));
});

export default router;
