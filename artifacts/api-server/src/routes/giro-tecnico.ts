import { Router, type IRouter } from "express";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { db, presidiTable, clientiTable } from "@workspace/db";
import { requireAuth, dateOnly } from "../lib/middleware";

const router: IRouter = Router();

const QuerySchema = z.object({
  mese: z.string().regex(/^\d{4}-\d{2}$/, "Formato mese atteso: YYYY-MM"),
});

function normalize(s: string): string {
  return s.trim().toUpperCase().replace(/\s+/g, " ");
}

router.get("/giro-tecnico", requireAuth, async (req, res): Promise<void> => {
  const parsed = QuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [yyyy, mm] = parsed.data.mese.split("-").map(Number);
  const inizio = new Date(Date.UTC(yyyy, mm - 1, 1));
  const fine = new Date(Date.UTC(yyyy, mm, 1));

  // Carica tutti i presidi con scadenza nel mese, join cliente
  const rows = await db
    .select({
      presidioId: presidiTable.id,
      codice: presidiTable.codice,
      tipo: presidiTable.tipo,
      ubicazione: presidiTable.ubicazione,
      prossimaScadenza: presidiTable.prossimaScadenza,
      esito: presidiTable.esito,
      clienteId: clientiTable.id,
      ragioneSociale: clientiTable.ragioneSociale,
      indirizzo: clientiTable.indirizzo,
      cap: clientiTable.cap,
      comune: clientiTable.comune,
      paese: clientiTable.paese,
      telefono: clientiTable.telefono,
      referente: clientiTable.referente,
    })
    .from(presidiTable)
    .innerJoin(clientiTable, sql`${presidiTable.clienteId} = ${clientiTable.id}`)
    .where(sql`${presidiTable.prossimaScadenza} >= ${inizio.toISOString().slice(0, 10)}
            AND ${presidiTable.prossimaScadenza} <  ${fine.toISOString().slice(0, 10)}`)
    .orderBy(presidiTable.prossimaScadenza);

  // Raggruppa per (comune||paese, cap) per definire le "zone" di intervento
  type Cluster = {
    chiave: string;
    comune: string;
    cap: string;
    clienti: Map<string, {
      clienteId: string;
      ragioneSociale: string;
      indirizzo: string;
      telefono: string;
      referente: string;
      presidi: Array<{
        id: number; codice: string; tipo: string; ubicazione: string;
        prossimaScadenza: string | null; esito: string;
      }>;
    }>;
  };

  const clusters = new Map<string, Cluster>();
  for (const r of rows) {
    const comune = normalize(r.comune || r.paese || "—");
    const cap = (r.cap || "").trim();
    const chiave = `${cap}|${comune}`;

    let cl = clusters.get(chiave);
    if (!cl) {
      cl = { chiave, comune, cap, clienti: new Map() };
      clusters.set(chiave, cl);
    }

    let cli = cl.clienti.get(r.clienteId);
    if (!cli) {
      cli = {
        clienteId: r.clienteId,
        ragioneSociale: r.ragioneSociale,
        indirizzo: r.indirizzo,
        telefono: r.telefono,
        referente: r.referente,
        presidi: [],
      };
      cl.clienti.set(r.clienteId, cli);
    }
    cli.presidi.push({
      id: r.presidioId,
      codice: r.codice,
      tipo: r.tipo,
      ubicazione: r.ubicazione,
      prossimaScadenza: dateOnly(r.prossimaScadenza),
      esito: r.esito,
    });
  }

  // Ordina cluster per dimensione (più presidi → giornata più piena → priorità alta)
  const clusterArr = Array.from(clusters.values())
    .map(c => {
      const clienti = Array.from(c.clienti.values()).sort((a, b) =>
        a.ragioneSociale.localeCompare(b.ragioneSociale, "it"),
      );
      const totPresidi = clienti.reduce((acc, x) => acc + x.presidi.length, 0);
      return {
        chiave: c.chiave,
        comune: c.comune,
        cap: c.cap,
        nClienti: clienti.length,
        nPresidi: totPresidi,
        // Stima ottimistica: 30 min/cliente + 5 min/presidio + 30 min spostamento
        stimaMinuti: clienti.length * 30 + totPresidi * 5 + 30,
        clienti,
      };
    })
    .sort((a, b) => b.nPresidi - a.nPresidi);

  const totaleClienti = clusterArr.reduce((a, c) => a + c.nClienti, 0);
  const totalePresidi = clusterArr.reduce((a, c) => a + c.nPresidi, 0);

  res.json({
    mese: parsed.data.mese,
    totaleZone: clusterArr.length,
    totaleClienti,
    totalePresidi,
    zone: clusterArr,
  });
});

export default router;
