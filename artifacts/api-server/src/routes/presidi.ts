import { Router, type IRouter } from "express";
import {
  db, presidiTable, presidiReiDettagliTable, presidiUesDettagliTable,
  clientiTable, schedeManutenzioneTable, interventiTable,
} from "@workspace/db";
import { eq, asc, desc } from "drizzle-orm";
import {
  ListPresidiResponse, CreatePresidioBody,
  GetPresidioParams, GetPresidioResponse,
  UpdatePresidioParams, UpdatePresidioBody,
  DeletePresidioParams,
  ListPresidiByClienteParams,
  GetPresidioStoricoParams, GetPresidioStoricoResponse,
} from "@workspace/api-zod";
import { requireAuth, isoDate, dateOnly } from "../lib/middleware";

const router: IRouter = Router();

function formatPresidio(p: any, clienteNome: string | null, rei: any | null, ues: any | null) {
  const { presidioId: _r, updatedAt: _ru, ...reiClean } = rei ?? {};
  const { presidioId: _u, updatedAt: _uu, ...uesClean } = ues ?? {};
  return {
    ...p,
    clienteNome,
    annoProduzione: p.annoProduzione ?? null,
    annoVitaFine: p.annoVitaFine ?? null,
    annoRevisione: p.annoRevisione ?? null,
    annoCollaudo: p.annoCollaudo ?? null,
    ultimaVerifica: dateOnly(p.ultimaVerifica),
    prossimaScadenza: dateOnly(p.prossimaScadenza),
    dettagliRei: rei ? reiClean : null,
    dettagliUes: ues ? uesClean : null,
    createdAt: isoDate(p.createdAt) ?? new Date().toISOString(),
    updatedAt: isoDate(p.updatedAt) ?? new Date().toISOString(),
  };
}

async function loadOne(id: number) {
  const [r] = await db
    .select({ p: presidiTable, clienteNome: clientiTable.ragioneSociale })
    .from(presidiTable)
    .leftJoin(clientiTable, eq(presidiTable.clienteId, clientiTable.id))
    .where(eq(presidiTable.id, id));
  if (!r) return null;
  let rei: any = null, ues: any = null;
  if (r.p.tipo === "REI") {
    const [x] = await db.select().from(presidiReiDettagliTable).where(eq(presidiReiDettagliTable.presidioId, id));
    rei = x ?? null;
  } else if (r.p.tipo === "UES") {
    const [x] = await db.select().from(presidiUesDettagliTable).where(eq(presidiUesDettagliTable.presidioId, id));
    ues = x ?? null;
  }
  return formatPresidio(r.p, r.clienteNome, rei, ues);
}

router.get("/presidi", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select({ p: presidiTable, clienteNome: clientiTable.ragioneSociale })
    .from(presidiTable)
    .leftJoin(clientiTable, eq(presidiTable.clienteId, clientiTable.id))
    .orderBy(asc(presidiTable.codice));
  // For list view we don't load REI/UES details (keep light)
  res.json(ListPresidiResponse.parse(rows.map(r => formatPresidio(r.p, r.clienteNome, null, null))));
});

router.get("/clienti/:id/presidi", requireAuth, async (req, res): Promise<void> => {
  const params = ListPresidiByClienteParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const rows = await db
    .select({ p: presidiTable, clienteNome: clientiTable.ragioneSociale })
    .from(presidiTable)
    .leftJoin(clientiTable, eq(presidiTable.clienteId, clientiTable.id))
    .where(eq(presidiTable.clienteId, params.data.id))
    .orderBy(asc(presidiTable.codice));
  res.json(rows.map(r => formatPresidio(r.p, r.clienteNome, null, null)));
});

router.post("/presidi", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreatePresidioBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { dettagliRei, dettagliUes, ...rest } = parsed.data;
  const [row] = await db.insert(presidiTable).values(rest).returning({ id: presidiTable.id });
  if (rest.tipo === "REI" && dettagliRei) {
    await db.insert(presidiReiDettagliTable).values({ presidioId: row.id, ...dettagliRei });
  } else if (rest.tipo === "UES" && dettagliUes) {
    await db.insert(presidiUesDettagliTable).values({ presidioId: row.id, ...dettagliUes });
  }
  const out = await loadOne(row.id);
  res.status(201).json(GetPresidioResponse.parse(out));
});

router.get("/presidi/:id", requireAuth, async (req, res): Promise<void> => {
  const params = GetPresidioParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const out = await loadOne(params.data.id);
  if (!out) { res.status(404).json({ error: "Presidio non trovato" }); return; }
  res.json(GetPresidioResponse.parse(out));
});

router.patch("/presidi/:id", requireAuth, async (req, res): Promise<void> => {
  const params = UpdatePresidioParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const parsed = UpdatePresidioBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { dettagliRei, dettagliUes, ...rest } = parsed.data;
  const [row] = await db
    .update(presidiTable)
    .set({ ...rest, updatedAt: new Date() })
    .where(eq(presidiTable.id, params.data.id))
    .returning();
  if (!row) { res.status(404).json({ error: "Presidio non trovato" }); return; }
  if (row.tipo === "REI" && dettagliRei) {
    await db.insert(presidiReiDettagliTable).values({ presidioId: row.id, ...dettagliRei })
      .onConflictDoUpdate({ target: presidiReiDettagliTable.presidioId, set: { ...dettagliRei, updatedAt: new Date() } });
  } else if (row.tipo === "UES" && dettagliUes) {
    await db.insert(presidiUesDettagliTable).values({ presidioId: row.id, ...dettagliUes })
      .onConflictDoUpdate({ target: presidiUesDettagliTable.presidioId, set: { ...dettagliUes, updatedAt: new Date() } });
  }
  const out = await loadOne(row.id);
  res.json(GetPresidioResponse.parse(out));
});

router.delete("/presidi/:id", requireAuth, async (req, res): Promise<void> => {
  const params = DeletePresidioParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  await db.delete(presidiTable).where(eq(presidiTable.id, params.data.id));
  res.sendStatus(204);
});

router.get("/presidi/:id/storico", requireAuth, async (req, res): Promise<void> => {
  const params = GetPresidioStoricoParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const rows = await db
    .select({ i: interventiTable, s: schedeManutenzioneTable, clienteNome: clientiTable.ragioneSociale })
    .from(interventiTable)
    .innerJoin(schedeManutenzioneTable, eq(interventiTable.schedaId, schedeManutenzioneTable.id))
    .leftJoin(clientiTable, eq(schedeManutenzioneTable.clienteId, clientiTable.id))
    .where(eq(interventiTable.presidioId, params.data.id))
    .orderBy(desc(schedeManutenzioneTable.data));
  const out = rows.map(r => ({
    intervento: {
      ...r.i,
      prossimaScadenza: dateOnly(r.i.prossimaScadenza),
      annoProduzioneSnap: r.i.annoProduzioneSnap ?? null,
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
  res.json(GetPresidioStoricoResponse.parse(out));
});

export default router;
