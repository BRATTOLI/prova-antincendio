import { Router, type IRouter } from "express";
import { z } from "zod";
import { sql, eq } from "drizzle-orm";
import {
  db, preventiviTable, preventiviVociTable, ricambiTable,
  clientiTable, schedeManutenzioneTable, interventiTable, presidiTable,
} from "@workspace/db";
import { requireAuth, dateOnly, isoDate } from "../lib/middleware";

const router: IRouter = Router();

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ── Helpers ────────────────────────────────────────────────────────────────
const LOCK_PREVENTIVI = 7411003;

async function genNextNumero(tx: Tx, anno: number): Promise<string> {
  const prefix = `PREV-${anno}-`;
  const rows = await tx.execute(sql`
    SELECT COALESCE(MAX(CAST(SUBSTRING(numero FROM ${prefix.length + 1}) AS INTEGER)), 0) + 1 AS next
    FROM preventivi
    WHERE numero LIKE ${prefix + "%"}
      AND SUBSTRING(numero FROM ${prefix.length + 1}) ~ '^[0-9]+$'
  `);
  const next = (rows.rows[0] as { next: number }).next;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

function num(v: string | number): number {
  if (typeof v === "number") return v;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function ricalcolaTotali(
  voci: Array<{ quantita: string | number; prezzoUnitario: string | number }>,
  ivaPct: string | number,
) {
  const totaleImponibile = voci.reduce((acc, v) => acc + num(v.quantita) * num(v.prezzoUnitario), 0);
  const ivaP = num(ivaPct);
  const totaleIva = totaleImponibile * (ivaP / 100);
  const totaleFinale = totaleImponibile + totaleIva;
  return {
    totaleImponibile: totaleImponibile.toFixed(2),
    totaleIva: totaleIva.toFixed(2),
    totaleFinale: totaleFinale.toFixed(2),
  };
}

async function loadFull(id: number) {
  const [p] = await db
    .select({
      preventivo: preventiviTable,
      cliente: clientiTable,
    })
    .from(preventiviTable)
    .innerJoin(clientiTable, eq(preventiviTable.clienteId, clientiTable.id))
    .where(eq(preventiviTable.id, id));
  if (!p) return null;
  const voci = await db
    .select()
    .from(preventiviVociTable)
    .where(eq(preventiviVociTable.preventivoId, id))
    .orderBy(preventiviVociTable.id);
  return {
    ...p.preventivo,
    data: dateOnly(p.preventivo.data),
    createdAt: isoDate(p.preventivo.createdAt),
    updatedAt: isoDate(p.preventivo.updatedAt),
    cliente: p.cliente,
    voci: voci.map(v => ({
      ...v,
      createdAt: isoDate(v.createdAt),
    })),
  };
}

// ── Schemi input ──────────────────────────────────────────────────────────
const VoceBody = z.object({
  ricambioId: z.number().int().nullable().optional(),
  presidioId: z.number().int().nullable().optional(),
  codice: z.string().default(""),
  descrizione: z.string().min(1),
  unita: z.string().default("pz"),
  quantita: z.union([z.string(), z.number()]).transform(v => String(v)),
  prezzoUnitario: z.union([z.string(), z.number()]).transform(v => String(v)),
  motivo: z.string().default(""),
});

const PreventivoBody = z.object({
  clienteId: z.string().min(1),
  schedaId: z.number().int().nullable().optional(),
  data: z.string().optional(),                  // YYYY-MM-DD, default oggi
  oggetto: z.string().default("Preventivo manutenzione antincendio"),
  note: z.string().default(""),
  iva: z.union([z.string(), z.number()]).transform(v => String(v)).optional(),
  voci: z.array(VoceBody).default([]),
});

const PreventivoUpdateBody = z.object({
  oggetto: z.string().optional(),
  note: z.string().optional(),
  iva: z.union([z.string(), z.number()]).transform(v => String(v)).optional(),
  stato: z.enum(["bozza", "inviato", "accettato", "rifiutato"]).optional(),
  voci: z.array(VoceBody).optional(),
});

// Mapping anomalia → ricambi suggeriti.
// Selezione semplice basata sul tipo di presidio + esito.
async function suggerisciRicambi(
  tipo: string,
  _esito: string,
): Promise<Array<{ ricambioId: number; codice: string; descrizione: string; unita: string; prezzoUnitario: string; quantita: string }>> {
  const rows = await db
    .select()
    .from(ricambiTable)
    .where(sql`${ricambiTable.categoria} = ${tipo} AND ${ricambiTable.attivo} = '1'`);

  if (rows.length === 0) return [];
  return rows.map(r => ({
    ricambioId: r.id,
    codice: r.codice,
    descrizione: r.descrizione,
    unita: r.unita,
    prezzoUnitario: r.prezzoUnitario,
    quantita: "1",
  }));
}

// ── Endpoints ──────────────────────────────────────────────────────────────

router.get("/preventivi", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: preventiviTable.id,
      numero: preventiviTable.numero,
      data: preventiviTable.data,
      stato: preventiviTable.stato,
      oggetto: preventiviTable.oggetto,
      totaleFinale: preventiviTable.totaleFinale,
      clienteId: preventiviTable.clienteId,
      ragioneSociale: clientiTable.ragioneSociale,
    })
    .from(preventiviTable)
    .innerJoin(clientiTable, eq(preventiviTable.clienteId, clientiTable.id))
    .orderBy(sql`${preventiviTable.data} DESC, ${preventiviTable.id} DESC`);

  res.json(rows.map(r => ({ ...r, data: dateOnly(r.data) })));
});

router.get("/preventivi/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "ID non valido" });
    return;
  }
  const full = await loadFull(id);
  if (!full) {
    res.status(404).json({ error: "Preventivo non trovato" });
    return;
  }
  res.json(full);
});

router.post("/preventivi", requireAuth, async (req, res): Promise<void> => {
  const parsed = PreventivoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const data = parsed.data.data || new Date().toISOString().slice(0, 10);
  try {
    const created = await db.transaction(async (tx) => {
      // Verifica cliente
      const [c] = await tx
        .select({ id: clientiTable.id })
        .from(clientiTable)
        .where(eq(clientiTable.id, parsed.data.clienteId));
      if (!c) throw new HttpError(404, `Cliente ${parsed.data.clienteId} non trovato`);

      await tx.execute(sql`SELECT pg_advisory_xact_lock(${LOCK_PREVENTIVI})`);
      const numero = await genNextNumero(tx, parseInt(data.slice(0, 4), 10));

      const totali = ricalcolaTotali(parsed.data.voci, parsed.data.iva ?? "22");

      const [prev] = await tx.insert(preventiviTable).values({
        numero,
        clienteId: parsed.data.clienteId,
        schedaId: parsed.data.schedaId ?? null,
        data,
        stato: "bozza",
        oggetto: parsed.data.oggetto,
        note: parsed.data.note,
        iva: parsed.data.iva ?? "22",
        totaleImponibile: totali.totaleImponibile,
        totaleIva: totali.totaleIva,
        totaleFinale: totali.totaleFinale,
      }).returning();

      if (parsed.data.voci.length > 0) {
        await tx.insert(preventiviVociTable).values(
          parsed.data.voci.map(v => ({
            preventivoId: prev.id,
            ricambioId: v.ricambioId ?? null,
            presidioId: v.presidioId ?? null,
            codice: v.codice,
            descrizione: v.descrizione,
            unita: v.unita,
            quantita: v.quantita,
            prezzoUnitario: v.prezzoUnitario,
            totale: (num(v.quantita) * num(v.prezzoUnitario)).toFixed(2),
            motivo: v.motivo,
          })),
        );
      }
      return prev.id;
    });

    const full = await loadFull(created);
    res.status(201).json(full);
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    req.log.error({ err }, "Errore creazione preventivo");
    res.status(500).json({ error: (err as Error).message });
  }
});

router.patch("/preventivi/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "ID non valido" });
    return;
  }
  const parsed = PreventivoUpdateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    await db.transaction(async (tx) => {
      // Row-lock sul preventivo per impedire ricalcolo totali concorrente.
      const [existing] = await tx
        .select()
        .from(preventiviTable)
        .where(eq(preventiviTable.id, id))
        .for("update");
      if (!existing) throw new HttpError(404, "Preventivo non trovato");

      const upd: Record<string, unknown> = { updatedAt: new Date() };
      if (parsed.data.oggetto !== undefined) upd.oggetto = parsed.data.oggetto;
      if (parsed.data.note !== undefined) upd.note = parsed.data.note;
      if (parsed.data.iva !== undefined) upd.iva = parsed.data.iva;
      if (parsed.data.stato !== undefined) upd.stato = parsed.data.stato;

      // Se cambiano voci, sostituiscile e ricalcola totali
      if (parsed.data.voci) {
        await tx.delete(preventiviVociTable).where(eq(preventiviVociTable.preventivoId, id));
        if (parsed.data.voci.length > 0) {
          await tx.insert(preventiviVociTable).values(
            parsed.data.voci.map(v => ({
              preventivoId: id,
              ricambioId: v.ricambioId ?? null,
              presidioId: v.presidioId ?? null,
              codice: v.codice,
              descrizione: v.descrizione,
              unita: v.unita,
              quantita: v.quantita,
              prezzoUnitario: v.prezzoUnitario,
              totale: (num(v.quantita) * num(v.prezzoUnitario)).toFixed(2),
              motivo: v.motivo,
            })),
          );
        }
        const ivaUse = parsed.data.iva ?? existing.iva;
        const totali = ricalcolaTotali(parsed.data.voci, ivaUse);
        upd.totaleImponibile = totali.totaleImponibile;
        upd.totaleIva = totali.totaleIva;
        upd.totaleFinale = totali.totaleFinale;
      } else if (parsed.data.iva !== undefined) {
        // IVA cambiata ma stesse voci → ricalcola da DB
        const voci = await tx
          .select({ quantita: preventiviVociTable.quantita, prezzoUnitario: preventiviVociTable.prezzoUnitario })
          .from(preventiviVociTable)
          .where(eq(preventiviVociTable.preventivoId, id));
        const totali = ricalcolaTotali(voci, parsed.data.iva);
        upd.totaleImponibile = totali.totaleImponibile;
        upd.totaleIva = totali.totaleIva;
        upd.totaleFinale = totali.totaleFinale;
      }

      await tx.update(preventiviTable).set(upd).where(eq(preventiviTable.id, id));
    });
    const full = await loadFull(id);
    res.json(full);
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    req.log.error({ err }, "Errore aggiornamento preventivo");
    res.status(500).json({ error: (err as Error).message });
  }
});

router.delete("/preventivi/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "ID non valido" });
    return;
  }
  const [r] = await db
    .delete(preventiviTable)
    .where(eq(preventiviTable.id, id))
    .returning({ id: preventiviTable.id });
  if (!r) {
    res.status(404).json({ error: "Preventivo non trovato" });
    return;
  }
  res.status(204).end();
});

// Genera bozza preventivo da una scheda di manutenzione: estrae anomalie,
// suggerisce ricambi dal listino, restituisce il preventivo creato.
router.post("/preventivi/da-scheda/:schedaId", requireAuth, async (req, res): Promise<void> => {
  const schedaId = Number(req.params.schedaId);
  if (!Number.isFinite(schedaId)) {
    res.status(400).json({ error: "ID scheda non valido" });
    return;
  }
  try {
    const [scheda] = await db
      .select()
      .from(schedeManutenzioneTable)
      .where(eq(schedeManutenzioneTable.id, schedaId));
    if (!scheda) throw new HttpError(404, "Scheda non trovata");

    // Carica interventi anomali (esito ≠ ok) della scheda + presidi
    const anomalie = await db
      .select({
        intervento: interventiTable,
        presidio: presidiTable,
      })
      .from(interventiTable)
      .leftJoin(presidiTable, eq(interventiTable.presidioId, presidiTable.id))
      .where(sql`${interventiTable.schedaId} = ${schedaId}
              AND ${interventiTable.esito} <> 'ok'`);

    if (anomalie.length === 0) {
      throw new HttpError(400, "Nessuna anomalia rilevata in questa scheda — niente da preventivare");
    }

    // Per ogni anomalia, suggerisci ricambi
    const voci: Array<z.infer<typeof VoceBody>> = [];
    for (const a of anomalie) {
      const tipo = a.intervento.presidioTipoSnap || a.presidio?.tipo || "GEN";
      const codice = a.intervento.presidioCodiceSnap || a.presidio?.codice || "—";
      const proposte = await suggerisciRicambi(tipo, a.intervento.esito);
      for (const p of proposte) {
        voci.push({
          ricambioId: p.ricambioId,
          presidioId: a.presidio?.id ?? null,
          codice: p.codice,
          descrizione: p.descrizione,
          unita: p.unita,
          quantita: p.quantita,
          prezzoUnitario: p.prezzoUnitario,
          motivo: `Anomalia ${tipo} ${codice}${a.intervento.note ? " — " + a.intervento.note : ""}`,
        });
      }
    }

    if (voci.length === 0) {
      throw new HttpError(400,
        "Nessun ricambio nel listino corrisponde alle anomalie rilevate. Aggiungi voci al listino dalla pagina Ricambi.",
      );
    }

    const data = new Date().toISOString().slice(0, 10);
    const created = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${LOCK_PREVENTIVI})`);
      const numero = await genNextNumero(tx, parseInt(data.slice(0, 4), 10));
      const totali = ricalcolaTotali(voci, "22");

      const [prev] = await tx.insert(preventiviTable).values({
        numero,
        clienteId: scheda.clienteId,
        schedaId,
        data,
        stato: "bozza",
        oggetto: `Preventivo ricambi - Scheda manutenzione del ${dateOnly(scheda.data)}`,
        note: `Generato automaticamente da ${anomalie.length} anomalie rilevate.`,
        iva: "22",
        totaleImponibile: totali.totaleImponibile,
        totaleIva: totali.totaleIva,
        totaleFinale: totali.totaleFinale,
      }).returning();

      await tx.insert(preventiviVociTable).values(
        voci.map(v => ({
          preventivoId: prev.id,
          ricambioId: v.ricambioId ?? null,
          presidioId: v.presidioId ?? null,
          codice: v.codice,
          descrizione: v.descrizione,
          unita: v.unita,
          quantita: v.quantita,
          prezzoUnitario: v.prezzoUnitario,
          totale: (num(v.quantita) * num(v.prezzoUnitario)).toFixed(2),
          motivo: v.motivo,
        })),
      );
      return prev.id;
    });

    const full = await loadFull(created);
    res.status(201).json(full);
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    req.log.error({ err }, "Errore generazione preventivo da scheda");
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
