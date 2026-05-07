import { Router, type IRouter } from "express";
import {
  db, presidiTable, schedeManutenzioneTable, interventiTable,
  clientiTable, preventiviTable, preventiviVociTable,
} from "@workspace/db";
import { sql, eq, gte } from "drizzle-orm";
import { requireAuth } from "../lib/middleware";

const router: IRouter = Router();

// Business Intelligence — statistiche aggregate per la dashboard BI.
// Tutto in un unico endpoint per minimizzare round-trip dal client.
router.get("/bi/stats", requireAuth, async (req, res): Promise<void> => {
  try {
    const today = new Date();
    const yyyy = today.getFullYear();
    // Inizio mese di 11 mesi fa (incluso il corrente → 12 mesi)
    const start = new Date(yyyy, today.getMonth() - 11, 1);
    const startISO = start.toISOString().slice(0, 10);
    const annoStartISO = `${yyyy}-01-01`;

    const [
      totaliRows,
      interventiPerMese,
      presidiPerTipo,
      esitiDistribuzione,
      materialiConsumati,
      preventiviPerStato,
    ] = await Promise.all([
      // KPI totali
      db.execute(sql`
        SELECT
          (SELECT count(*)::int FROM ${clientiTable})                AS clienti,
          (SELECT count(*)::int FROM ${presidiTable})                AS presidi,
          (SELECT count(*)::int FROM ${schedeManutenzioneTable})     AS schede,
          (SELECT count(*)::int FROM ${interventiTable})             AS interventi,
          (SELECT count(*)::int FROM ${preventiviTable})             AS preventivi
      `),
      // Interventi per mese (ultimi 12 mesi) — join via schede.data
      db
        .select({
          mese: sql<string>`to_char(${schedeManutenzioneTable.data}, 'YYYY-MM')`,
          count: sql<number>`count(*)::int`,
        })
        .from(interventiTable)
        .innerJoin(schedeManutenzioneTable, eq(interventiTable.schedaId, schedeManutenzioneTable.id))
        .where(gte(schedeManutenzioneTable.data, startISO))
        .groupBy(sql`to_char(${schedeManutenzioneTable.data}, 'YYYY-MM')`)
        .orderBy(sql`to_char(${schedeManutenzioneTable.data}, 'YYYY-MM')`),
      // Presidi per tipo
      db
        .select({
          tipo: presidiTable.tipo,
          count: sql<number>`count(*)::int`,
        })
        .from(presidiTable)
        .groupBy(presidiTable.tipo)
        .orderBy(sql`count(*) DESC`),
      // Esiti interventi (ultimi 12 mesi)
      db
        .select({
          esito: interventiTable.esito,
          count: sql<number>`count(*)::int`,
        })
        .from(interventiTable)
        .innerJoin(schedeManutenzioneTable, eq(interventiTable.schedaId, schedeManutenzioneTable.id))
        .where(gte(schedeManutenzioneTable.data, startISO))
        .groupBy(interventiTable.esito),
      // Materiali consumati: somma quantita+totale dalle voci dei preventivi
      // (stato accettato | inviato) dell'anno corrente, raggruppato per codice.
      db
        .select({
          codice: preventiviVociTable.codice,
          descrizione: preventiviVociTable.descrizione,
          quantita: sql<string>`sum(${preventiviVociTable.quantita})::numeric(12,2)`,
          totale:   sql<string>`sum(${preventiviVociTable.totale})::numeric(12,2)`,
        })
        .from(preventiviVociTable)
        .innerJoin(preventiviTable, eq(preventiviVociTable.preventivoId, preventiviTable.id))
        .where(sql`${preventiviTable.data} >= ${annoStartISO} AND ${preventiviTable.stato} IN ('accettato','inviato')`)
        .groupBy(preventiviVociTable.codice, preventiviVociTable.descrizione)
        .orderBy(sql`sum(${preventiviVociTable.totale}) DESC`)
        .limit(20),
      // Preventivi per stato (anno corrente)
      db
        .select({
          stato: preventiviTable.stato,
          count: sql<number>`count(*)::int`,
          totale: sql<string>`coalesce(sum(${preventiviTable.totaleFinale}),0)::numeric(12,2)`,
        })
        .from(preventiviTable)
        .where(gte(preventiviTable.data, annoStartISO))
        .groupBy(preventiviTable.stato),
    ]);

    const totali = totaliRows.rows[0] as Record<string, number> | undefined;

    // Riempi mesi mancanti con count=0 (così il grafico è continuo)
    const mesiMap = new Map<string, number>();
    for (const r of interventiPerMese) mesiMap.set(r.mese, r.count);
    const interventiPerMeseFull: { mese: string; count: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(yyyy, today.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      interventiPerMeseFull.push({ mese: key, count: mesiMap.get(key) ?? 0 });
    }

    res.json({
      totali: totali ?? { clienti: 0, presidi: 0, schede: 0, interventi: 0, preventivi: 0 },
      interventiPerMese: interventiPerMeseFull,
      presidiPerTipo,
      esitiDistribuzione,
      materialiConsumati,
      preventiviPerStato,
      periodoDa: startISO,
      periodoA: today.toISOString().slice(0, 10),
    });
  } catch (err) {
    req.log.error({ err }, "Errore BI stats");
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
