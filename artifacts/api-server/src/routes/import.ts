import { Router, type IRouter } from "express";
import { z } from "zod";
import { sql } from "drizzle-orm";
import {
  db, clientiTable, presidiTable,
  presidiReiDettagliTable, presidiUesDettagliTable,
} from "@workspace/db";
import { requireAuth } from "../lib/middleware";

const router: IRouter = Router();

const ReiDettagliSchema = z.object({
  tipoRei: z.string().optional(),
  ante: z.string().optional(),
  marcaCe: z.string().optional(),
  chiudiporta: z.string().optional(),
  dinamometroLibera: z.string().optional(),
  dinamometroPressione: z.string().optional(),
  viteria: z.string().optional(),
  cerniere: z.string().optional(),
  ossidazione: z.string().optional(),
  verniciatura: z.string().optional(),
  guarnizioniTermoespandenti: z.string().optional(),
  guarnizioniBattuta: z.string().optional(),
  coordinatoreChiusura: z.string().optional(),
  giocoPortaTelaio: z.string().optional(),
  integritaMeccanica: z.string().optional(),
  rientroScrocchi: z.string().optional(),
  manutenzioneEseguita: z.string().optional(),
  barraAltezza: z.string().optional(),
  barraLunghezza: z.string().optional(),
}).partial();

const UesDettagliSchema = z.object({
  dispositivo: z.string().optional(),
  tipoUes: z.string().optional(),
  ante: z.string().optional(),
  marcaCe: z.string().optional(),
  dinamometroLibera: z.string().optional(),
  dinamometroPressione: z.string().optional(),
  viteria: z.string().optional(),
  cerniere: z.string().optional(),
  ossidazione: z.string().optional(),
  verniciatura: z.string().optional(),
  integritaMeccanica: z.string().optional(),
  rientroScrocchi: z.string().optional(),
  manutenzioneEseguita: z.string().optional(),
  barraAltezza: z.string().optional(),
  barraLunghezza: z.string().optional(),
}).partial();

const PresidioImportSchema = z.object({
  ubicazione: z.string().default(""),
  matricola: z.string().default(""),
  costruttore: z.string().default(""),
  annoProduzione: z.number().int().nullable().optional(),
  annoVitaFine: z.number().int().nullable().optional(),
  annoRevisione: z.number().int().nullable().optional(),
  annoCollaudo: z.number().int().nullable().optional(),
  esito: z.string().default("N.V."),
  agenteEstinguente: z.string().default(""),
  pesoKg: z.string().default(""),
  pesoTotaleKg: z.string().default(""),
  note: z.string().default(""),
  dettagliRei: ReiDettagliSchema.nullable().optional(),
  dettagliUes: UesDettagliSchema.nullable().optional(),
});

const NuovoClienteSchema = z.object({
  ragioneSociale: z.string().min(1),
  indirizzo: z.string().optional().default(""),
  paese: z.string().optional().default(""),
  cap: z.string().optional().default(""),
  referente: z.string().optional().default(""),
  telefono: z.string().optional().default(""),
  email: z.string().optional().default(""),
  piva: z.string().optional().default(""),
  tipo: z.string().optional().default(""),
});

const BulkImportBody = z.object({
  tipo: z.string().min(1),
  clienteId: z.string().nullable().optional(),
  nuovoCliente: NuovoClienteSchema.nullable().optional(),
  presidi: z.array(PresidioImportSchema).min(1),
}).refine(
  (d) => Boolean(d.clienteId) || Boolean(d.nuovoCliente),
  { message: "Indicare clienteId esistente oppure nuovoCliente" },
);

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Advisory locks transaction-scoped per evitare race su generazione codici.
// Si rilasciano automaticamente al commit/rollback della transazione.
const LOCK_KEY_CLIENTI = 7411001; // arbitrario, namespace globale "clienti.id"
async function lockClienti(tx: Tx): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${LOCK_KEY_CLIENTI})`);
}
async function lockPresidiCliente(tx: Tx, cliId: string): Promise<void> {
  // hashtext restituisce int4 — scope per-cliente
  await tx.execute(sql`SELECT pg_advisory_xact_lock(7411002, hashtext(${cliId}))`);
}

async function genNextClienteId(tx: Tx): Promise<string> {
  const rows = await tx.execute(sql`
    SELECT COALESCE(MAX(CAST(SUBSTRING(id FROM 5) AS INTEGER)), 0) + 1 AS next
    FROM clienti
    WHERE id ~ '^CLI-[0-9]+$'
  `);
  const next = (rows.rows[0] as { next: number }).next;
  return `CLI-${String(next).padStart(3, "0")}`;
}

router.post("/import/bulk", requireAuth, async (req, res): Promise<void> => {
  const parsed = BulkImportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { tipo, clienteId, nuovoCliente, presidi } = parsed.data;

  try {
    const result = await db.transaction(async (tx) => {
      // 1) Risolvi cliente: esistente o nuovo
      let cliId: string;
      let clienteCreato = false;
      let ragioneSocialeCliente = "";

      if (clienteId) {
        const [c] = await tx
          .select()
          .from(clientiTable)
          .where(sql`${clientiTable.id} = ${clienteId}`);
        if (!c) throw new HttpError(404, `Cliente ${clienteId} non trovato`);
        cliId = c.id;
        ragioneSocialeCliente = c.ragioneSociale;
      } else if (nuovoCliente) {
        await lockClienti(tx);
        cliId = await genNextClienteId(tx);
        const [c] = await tx
          .insert(clientiTable)
          .values({ id: cliId, ...nuovoCliente })
          .returning();
        clienteCreato = true;
        ragioneSocialeCliente = c.ragioneSociale;
      } else {
        throw new HttpError(400, "Nessun cliente specificato");
      }

      // 2) Lock per-cliente sul progressivo presidi, poi calcola maxNum
      await lockPresidiCliente(tx, cliId);
      const prefisso = cliId.replace("CLI-", "IMP");
      const esistenti = await tx
        .select({
          codice: presidiTable.codice,
          matricola: presidiTable.matricola,
          tipo: presidiTable.tipo,
          ubicazione: presidiTable.ubicazione,
        })
        .from(presidiTable)
        .where(sql`${presidiTable.clienteId} = ${cliId}`);

      // Trova i numeri liberi nella sequenza (riempie i buchi).
      // Es: con IMP001-001..003, 005, ritorna [4, 6, 7, ...].
      const used = new Set<number>();
      for (const e of esistenti) {
        const tail = (e.codice || "").split("-").pop() ?? "";
        const n = parseInt(tail, 10);
        if (!Number.isNaN(n) && n > 0) used.add(n);
      }
      // Generatore "primo libero": cammina partendo da 1 e salta i numeri usati.
      let cursor = 1;
      function nextFreeNum(): number {
        while (used.has(cursor)) cursor++;
        const out = cursor;
        used.add(out);
        cursor++;
        return out;
      }

      // 3) Set matricole esistenti per dedup (tutti i tipi usano matricola;
      //    per UES il client mette il numero uscita in matricola)
      const matricoleEsistenti = new Set<string>();
      for (const e of esistenti) {
        if (e.tipo !== tipo) continue; // dedup scoped per tipo presidio
        const m = (e.matricola || "").trim().toLowerCase();
        if (m && m !== "—") matricoleEsistenti.add(m);
      }

      // 4) Inserisci presidi (con dedup per matricola)
      let inseriti = 0;
      let duplicatiSaltati = 0;
      const isFuzzyMatricolaTipo = tipo === "IDR" || tipo === "NSP";

      for (const p of presidi) {
        const dedupKey = (p.matricola || "").trim().toLowerCase();

        if (
          !isFuzzyMatricolaTipo &&
          dedupKey &&
          dedupKey !== "—" &&
          matricoleEsistenti.has(dedupKey)
        ) {
          duplicatiSaltati++;
          continue;
        }

        const num = nextFreeNum();
        const codice = `${prefisso}-${String(num).padStart(3, "0")}`;

        const [row] = await tx
          .insert(presidiTable)
          .values({
            codice,
            tipo,
            clienteId: cliId,
            ubicazione: p.ubicazione || "",
            matricola: p.matricola || "",
            costruttore: p.costruttore || "",
            annoProduzione: p.annoProduzione ?? null,
            annoVitaFine: p.annoVitaFine ?? null,
            annoRevisione: p.annoRevisione ?? null,
            annoCollaudo: p.annoCollaudo ?? null,
            esito: p.esito || "N.V.",
            agenteEstinguente: p.agenteEstinguente || "",
            pesoKg: p.pesoKg || "",
            pesoTotaleKg: p.pesoTotaleKg || "",
            note: p.note || "",
          })
          .returning({ id: presidiTable.id });

        if (tipo === "REI" && p.dettagliRei) {
          await tx.insert(presidiReiDettagliTable).values({
            presidioId: row.id,
            ...p.dettagliRei,
          });
        } else if (tipo === "UES" && p.dettagliUes) {
          await tx.insert(presidiUesDettagliTable).values({
            presidioId: row.id,
            ...p.dettagliUes,
          });
        }

        if (dedupKey && dedupKey !== "—") matricoleEsistenti.add(dedupKey);
        inseriti++;
      }

      return {
        clienteId: cliId,
        ragioneSociale: ragioneSocialeCliente,
        clienteCreato,
        inseriti,
        duplicatiSaltati,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    req.log.error({ err }, "Errore import bulk");
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
