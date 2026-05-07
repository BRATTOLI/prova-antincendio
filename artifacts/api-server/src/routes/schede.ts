import { Router, type IRouter } from "express";
import {
  db, schedeManutenzioneTable, interventiTable, presidiTable, clientiTable,
} from "@workspace/db";
import { eq, asc, desc, sql, inArray } from "drizzle-orm";
import {
  ListSchedeResponse, CreateSchedaBody,
  GetSchedaParams, GetSchedaResponse,
  DeleteSchedaParams,
  ListSchedeByClienteParams, ListSchedeByClienteResponse,
} from "@workspace/api-zod";
import { requireAuth, isoDate, dateOnly } from "../lib/middleware";

const router: IRouter = Router();

function formatScheda(s: any, clienteNome: string | null, n: number) {
  return {
    ...s,
    clienteNome,
    data: dateOnly(s.data)!,
    firmaClienteData: isoDate(s.firmaClienteData),
    numeroInterventi: n,
    createdAt: isoDate(s.createdAt)!,
  };
}

function formatIntervento(i: any) {
  return {
    ...i,
    annoProduzioneSnap: i.annoProduzioneSnap ?? null,
    prossimaScadenza: dateOnly(i.prossimaScadenza),
    createdAt: isoDate(i.createdAt)!,
  };
}

async function loadSchedaWithInterventi(id: number) {
  const [r] = await db
    .select({ s: schedeManutenzioneTable, clienteNome: clientiTable.ragioneSociale })
    .from(schedeManutenzioneTable)
    .leftJoin(clientiTable, eq(schedeManutenzioneTable.clienteId, clientiTable.id))
    .where(eq(schedeManutenzioneTable.id, id));
  if (!r) return null;
  const interventi = await db
    .select()
    .from(interventiTable)
    .where(eq(interventiTable.schedaId, id))
    .orderBy(asc(interventiTable.numeroProgressivo));
  return {
    scheda: formatScheda(r.s, r.clienteNome, interventi.length),
    interventi: interventi.map(formatIntervento),
  };
}

router.get("/schede", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      s: schedeManutenzioneTable,
      clienteNome: clientiTable.ragioneSociale,
      n: sql<number>`(SELECT COUNT(*)::int FROM interventi WHERE interventi.scheda_id = schede_manutenzione.id)`,
    })
    .from(schedeManutenzioneTable)
    .leftJoin(clientiTable, eq(schedeManutenzioneTable.clienteId, clientiTable.id))
    .orderBy(desc(schedeManutenzioneTable.data));
  res.json(ListSchedeResponse.parse(rows.map(r => formatScheda(r.s, r.clienteNome, r.n))));
});

router.get("/clienti/:id/schede", requireAuth, async (req, res): Promise<void> => {
  const params = ListSchedeByClienteParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const rows = await db
    .select({ s: schedeManutenzioneTable, clienteNome: clientiTable.ragioneSociale })
    .from(schedeManutenzioneTable)
    .leftJoin(clientiTable, eq(schedeManutenzioneTable.clienteId, clientiTable.id))
    .where(eq(schedeManutenzioneTable.clienteId, params.data.id))
    .orderBy(desc(schedeManutenzioneTable.data));

  if (rows.length === 0) { res.json(ListSchedeByClienteResponse.parse([])); return; }

  const schedaIds = rows.map(r => r.s.id);
  const allInterventi = await db
    .select()
    .from(interventiTable)
    .where(inArray(interventiTable.schedaId, schedaIds))
    .orderBy(asc(interventiTable.schedaId), asc(interventiTable.numeroProgressivo));

  const byScheda = new Map<number, typeof allInterventi>();
  for (const it of allInterventi) {
    const arr = byScheda.get(it.schedaId) ?? [];
    arr.push(it);
    byScheda.set(it.schedaId, arr);
  }

  const result = rows.map(r => {
    const interventi = byScheda.get(r.s.id) ?? [];
    return {
      scheda: formatScheda(r.s, r.clienteNome, interventi.length),
      interventi: interventi.map(formatIntervento),
    };
  });
  res.json(ListSchedeByClienteResponse.parse(result));
});

router.post("/schede", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateSchedaBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { interventi, ...header } = parsed.data;

  let schedaId: number;
  try {
    schedaId = await db.transaction(async (tx) => {
      const [scheda] = await tx.insert(schedeManutenzioneTable).values(header).returning();
      const presidioIds = interventi.map(i => i.presidioId).filter((x): x is number => x != null);
      const presidiMap = new Map<number, typeof presidiTable.$inferSelect>();
      if (presidioIds.length > 0) {
        const presidi = await tx.select().from(presidiTable).where(inArray(presidiTable.id, presidioIds));
        for (const p of presidi) presidiMap.set(p.id, p);
      }

      let n = 1;
      for (const it of interventi) {
        const p = it.presidioId ? presidiMap.get(it.presidioId) : undefined;
        const snap = p ? {
          presidioCodiceSnap: p.codice, presidioTipoSnap: p.tipo,
          ubicazioneSnap: p.ubicazione, matricolaSnap: p.matricola,
          costruttoreSnap: p.costruttore, agenteSnap: p.agenteEstinguente,
          pesoSnap: p.pesoKg, pesoTotaleSnap: p.pesoTotaleKg,
          revEffettuataSnap: p.annoRevisione ? String(p.annoRevisione) : "",
          revProssimaSnap: "",
          collaudoEffettuatoSnap: p.annoCollaudo ? String(p.annoCollaudo) : "",
          vitaSnap: p.annoVitaFine ? String(p.annoVitaFine) : "",
          annoProduzioneSnap: p.annoProduzione,
        } : {
          presidioCodiceSnap: "", presidioTipoSnap: "", ubicazioneSnap: "",
          matricolaSnap: "", costruttoreSnap: "", agenteSnap: "",
          pesoSnap: "", pesoTotaleSnap: "",
          revEffettuataSnap: "", revProssimaSnap: "",
          collaudoEffettuatoSnap: "", vitaSnap: "",
          annoProduzioneSnap: null,
        };

        if (p) {
          await tx.update(presidiTable).set({
            ultimaVerifica: header.data,
            prossimaScadenza: it.prossimaScadenza ?? p.prossimaScadenza,
            esito: it.esito === "ok" ? "CONFORME" : it.esito === "nc" ? "NON CONFORME" : "VERIFICATO",
            updatedAt: new Date(),
          }).where(eq(presidiTable.id, p.id));
        }

        await tx.insert(interventiTable).values({
          schedaId: scheda.id,
          presidioId: it.presidioId ?? null,
          numeroProgressivo: n++,
          esito: it.esito,
          note: it.note ?? "",
          prossimaScadenza: it.prossimaScadenza ?? null,
          ...snap,
        });
      }
      return scheda.id;
    });
  } catch (err) {
    req.log.error({ err }, "schede.create transaction failed");
    res.status(500).json({ error: "Errore durante la creazione della scheda" });
    return;
  }

  const out = await loadSchedaWithInterventi(schedaId);
  res.status(201).json(GetSchedaResponse.parse(out));
});

router.get("/schede/:id", requireAuth, async (req, res): Promise<void> => {
  const params = GetSchedaParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const out = await loadSchedaWithInterventi(params.data.id);
  if (!out) { res.status(404).json({ error: "Scheda non trovata" }); return; }
  res.json(GetSchedaResponse.parse(out));
});

router.delete("/schede/:id", requireAuth, async (req, res): Promise<void> => {
  const params = DeleteSchedaParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  await db.delete(schedeManutenzioneTable).where(eq(schedeManutenzioneTable.id, params.data.id));
  res.sendStatus(204);
});

// Salva (o aggiorna) la firma cliente touchpad
router.patch("/schede/:id/firma", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "ID non valido" }); return; }

  const body = req.body as { firmaClienteBase64?: unknown; firmataDal?: unknown };
  const firma = typeof body.firmaClienteBase64 === "string" ? body.firmaClienteBase64.trim() : "";
  const firmataDal = typeof body.firmataDal === "string" ? body.firmataDal.trim() : undefined;

  if (!firma.startsWith("data:image/")) {
    res.status(400).json({ error: "Firma base64 mancante o non valida" });
    return;
  }
  if (firma.length > 2 * 1024 * 1024) {
    res.status(413).json({ error: "Firma troppo grande" });
    return;
  }

  const update: Record<string, unknown> = {
    firmaClienteBase64: firma,
    firmaClienteData: new Date(),
  };
  if (firmataDal !== undefined) update.firmataDal = firmataDal;

  const [row] = await db
    .update(schedeManutenzioneTable)
    .set(update)
    .where(eq(schedeManutenzioneTable.id, id))
    .returning();
  if (!row) { res.status(404).json({ error: "Scheda non trovata" }); return; }
  res.json({ ok: true });
});

router.delete("/schede/:id/firma", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "ID non valido" }); return; }
  await db
    .update(schedeManutenzioneTable)
    .set({ firmaClienteBase64: "", firmaClienteData: null })
    .where(eq(schedeManutenzioneTable.id, id));
  res.sendStatus(204);
});

export default router;
