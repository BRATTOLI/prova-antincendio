import { Router, type IRouter } from "express";
import { db, clientiTable, presidiTable } from "@workspace/db";
import { eq, asc, sql } from "drizzle-orm";
import {
  ListClientiResponse, CreateClienteBody,
  GetClienteParams, GetClienteResponse,
  UpdateClienteParams, UpdateClienteBody,
  DeleteClienteParams,
} from "@workspace/api-zod";
import { requireAuth, isoDate, dateOnly } from "../lib/middleware";

const router: IRouter = Router();

function formatCliente(row: any, numeroPresidi = 0) {
  return {
    ...row,
    cpiScadenza: dateOnly(row.cpiScadenza),
    contrattoScadenza: dateOnly(row.contrattoScadenza),
    numeroPresidi,
    createdAt: isoDate(row.createdAt) ?? new Date().toISOString(),
    updatedAt: isoDate(row.updatedAt) ?? new Date().toISOString(),
  };
}

// Trova il PRIMO numero libero nella sequenza CLI-NNN.
// Esempio: con CLI-001..CLI-009, CLI-011, CLI-012, ritorna CLI-010.
// Se la sequenza è completa (CLI-001..CLI-N) ritorna CLI-(N+1).
async function genNextId(): Promise<string> {
  const rows = await db.execute(sql`
    WITH used AS (
      SELECT CAST(SUBSTRING(id FROM 5) AS INTEGER) AS n
      FROM clienti
      WHERE id ~ '^CLI-[0-9]+$'
    ),
    bounds AS (
      SELECT COALESCE(MAX(n), 0) AS maxn FROM used
    )
    SELECT MIN(s.n) AS next
    FROM bounds b,
         generate_series(1, b.maxn + 1) AS s(n)
    WHERE s.n NOT IN (SELECT n FROM used)
  `);
  const next = Number((rows.rows[0] as any).next) || 1;
  return `CLI-${String(next).padStart(3, "0")}`;
}

router.get("/clienti", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      cli: clientiTable,
      numeroPresidi: sql<number>`(SELECT COUNT(*)::int FROM presidi WHERE presidi.cliente_id = clienti.id)`,
    })
    .from(clientiTable)
    .orderBy(asc(clientiTable.ragioneSociale));
  res.json(ListClientiResponse.parse(rows.map(r => formatCliente(r.cli, r.numeroPresidi))));
});

router.post("/clienti", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateClienteBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const id = parsed.data.id || await genNextId();
  const { id: _, ...rest } = parsed.data;
  const [row] = await db.insert(clientiTable).values({ id, ...rest }).returning();
  res.status(201).json(GetClienteResponse.parse(formatCliente(row, 0)));
});

router.get("/clienti/:id", requireAuth, async (req, res): Promise<void> => {
  const params = GetClienteParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const [r] = await db
    .select({
      cli: clientiTable,
      numeroPresidi: sql<number>`(SELECT COUNT(*)::int FROM presidi WHERE presidi.cliente_id = clienti.id)`,
    })
    .from(clientiTable)
    .where(eq(clientiTable.id, params.data.id));
  if (!r) { res.status(404).json({ error: "Cliente non trovato" }); return; }
  res.json(GetClienteResponse.parse(formatCliente(r.cli, r.numeroPresidi)));
});

router.patch("/clienti/:id", requireAuth, async (req, res): Promise<void> => {
  const params = UpdateClienteParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  const parsed = UpdateClienteBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [row] = await db
    .update(clientiTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(clientiTable.id, params.data.id))
    .returning();
  if (!row) { res.status(404).json({ error: "Cliente non trovato" }); return; }
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(presidiTable)
    .where(eq(presidiTable.clienteId, row.id));
  res.json(GetClienteResponse.parse(formatCliente(row, count)));
});

router.delete("/clienti/:id", requireAuth, async (req, res): Promise<void> => {
  const params = DeleteClienteParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "ID non valido" }); return; }
  await db.delete(clientiTable).where(eq(clientiTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
