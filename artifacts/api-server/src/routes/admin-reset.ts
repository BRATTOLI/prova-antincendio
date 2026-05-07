import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAdmin } from "../lib/middleware";
import storiciData from "../data/storici.json";
import presidiAnagraficaData from "../data/presidi-anagrafica.json";

type PresidioAnagrafica = {
  cliId?: string;
  cod?: string;
  agente?: string;
  peso?: string;
  pesotot?: string;
  costr?: string;
};

type StoricoIntervento = {
  codicePresidio: string;
  tipoSnap?: string;
  ubicazioneSnap?: string;
  matricolaSnap?: string;
  costruttoreSnap?: string;
  annoProduzioneSnap?: string;
  agenteSnap?: string;
  pesoSnap?: string;
  pesoTotaleSnap?: string;
  revEffSnap?: string;
  revProssSnap?: string;
  collEffSnap?: string;
  vitaSnap?: string;
  esito?: string;
  note?: string;
  prossimaScadenzaIso?: string | null;
};

type StoricoScheda = {
  sessId: string;
  cliId: string;
  dataIso: string | null;
  tecnico?: string;
  operazione?: string;
  norma?: string;
  noteScheda?: string;
  interventi: StoricoIntervento[];
};

const router: IRouter = Router();

/**
 * Importa schede e interventi storici dal file HTML originale di Brattoli.
 * NON cancella nulla: aggiunge schede + interventi mappando i codici presidio
 * (es. IMP002-001) ai presidi attualmente presenti nel DB. Salta le schede
 * che hanno il sessId già importato in precedenza per essere idempotente.
 */
router.post("/admin/import-storici", requireAdmin, async (req, res): Promise<void> => {
  const data = storiciData as { schede: StoricoScheda[] };
  const schede = data.schede ?? [];

  try {
    const result = await db.transaction(async (tx) => {
      // 1) Mappa (cliente_id, codice) → presidio.id
      // Il vincolo univoco DB è (cliente_id, codice), quindi lo stesso codice
      // (es. "EST. 01") può esistere su clienti diversi: la chiave deve essere
      // composta per evitare di mappare un intervento al presidio sbagliato.
      const presRows = await tx.execute<{ id: number; codice: string; cliente_id: string }>(sql`
        SELECT id, codice, cliente_id FROM presidi
      `);
      const presByCliCod = new Map<string, number>();
      for (const r of presRows.rows) {
        presByCliCod.set(`${r.cliente_id}::${r.codice}`, r.id);
      }

      // 2) Clienti esistenti
      const cliRows = await tx.execute<{ id: string }>(sql`SELECT id FROM clienti`);
      const cliExist = new Set(cliRows.rows.map((r) => r.id));

      // 3) Idempotenza: solo via tag "[importato sessId=...]" nelle note.
      //    NON deduplichiamo per (cliente, data) perché Brattoli registrava
      //    più visite nello stesso giorno per operazioni diverse (Controllo
      //    att.4.5, Controllo IDR/NSP, ecc.) — sono schede distinte legittime.
      const giaRows = await tx.execute<{ note_scheda: string }>(sql`
        SELECT note_scheda FROM schede_manutenzione
        WHERE note_scheda LIKE '%[importato sessId=%'
      `);
      const giaImportatiSess = new Set<string>();
      for (const r of giaRows.rows) {
        const m = /\[importato sessId=([^\]]+)\]/.exec(r.note_scheda || "");
        if (m) giaImportatiSess.add(m[1]);
      }

      let schedeCreate = 0;
      let interventiCreati = 0;
      let schedeSaltate = 0;
      let interventiSaltati = 0;

      for (const s of schede) {
        if (!s.dataIso || !s.cliId || !cliExist.has(s.cliId)) {
          schedeSaltate++;
          continue;
        }
        if (giaImportatiSess.has(s.sessId)) {
          schedeSaltate++;
          continue;
        }
        giaImportatiSess.add(s.sessId);

        const noteSchedaConTag = `${s.noteScheda || ""}[importato sessId=${s.sessId}]`;

        const inserted = await tx.execute<{ id: number }>(sql`
          INSERT INTO schede_manutenzione
            (cliente_id, data, tecnico, tipo_scheda, operazione, norma, note_scheda)
          VALUES
            (${s.cliId}, ${s.dataIso}, ${s.tecnico ?? ""}, 'misto',
             ${s.operazione ?? ""}, ${s.norma ?? ""}, ${noteSchedaConTag})
          RETURNING id
        `);
        const schedaId = inserted.rows[0].id;
        schedeCreate++;

        let progressivo = 0;
        for (const i of s.interventi) {
          progressivo++;
          // Lookup composto (cliente, codice) per evitare di mappare al
          // presidio di un altro cliente con codice omonimo.
          const presidioId = presByCliCod.get(`${s.cliId}::${i.codicePresidio}`);
          if (!presidioId) {
            interventiSaltati++;
            continue;
          }
          const annoProd = i.annoProduzioneSnap
            ? parseInt(i.annoProduzioneSnap, 10) || null
            : null;

          await tx.execute(sql`
            INSERT INTO interventi
              (scheda_id, presidio_id, numero_progressivo, esito, note,
               prossima_scadenza, presidio_codice_snap, presidio_tipo_snap,
               ubicazione_snap, matricola_snap, costruttore_snap,
               anno_produzione_snap, agente_snap, peso_snap, peso_totale_snap,
               rev_effettuata_snap, rev_prossima_snap, collaudo_effettuato_snap,
               vita_snap)
            VALUES
              (${schedaId}, ${presidioId}, ${progressivo},
               ${i.esito || "ok"}, ${i.note || ""},
               ${i.prossimaScadenzaIso || null},
               ${i.codicePresidio}, ${i.tipoSnap || ""},
               ${i.ubicazioneSnap || ""}, ${i.matricolaSnap || ""},
               ${i.costruttoreSnap || ""}, ${annoProd},
               ${i.agenteSnap || ""}, ${i.pesoSnap || ""},
               ${i.pesoTotaleSnap || ""}, ${i.revEffSnap || ""},
               ${i.revProssSnap || ""}, ${i.collEffSnap || ""},
               ${i.vitaSnap || ""})
          `);
          interventiCreati++;
        }
      }

      return { schedeCreate, interventiCreati, schedeSaltate, interventiSaltati };
    });

    req.log.info({ result }, "Admin import-storici completato");
    res.json({
      ok: true,
      message: `Importati ${result.schedeCreate} schede e ${result.interventiCreati} interventi (${result.schedeSaltate} schede già presenti saltate)`,
      ...result,
    });
  } catch (err) {
    req.log.error({ err }, "Errore admin import-storici");
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * Recupera anagrafica presidi (agente, peso, peso totale, costruttore)
 * dal file HTML originale. Non tocca nient'altro: solo UPDATE dei campi
 * che nel DB sono vuoti, matchando per (cliente_id, codice).
 */
router.post("/admin/recupera-anagrafica-presidi", requireAdmin, async (req, res): Promise<void> => {
  try {
    const fonti = presidiAnagraficaData as PresidioAnagrafica[];
    const result = await db.transaction(async (tx) => {
      const presRows = await tx.execute<{ id: number; codice: string; cliente_id: string }>(
        sql`SELECT id, codice, cliente_id FROM presidi`,
      );
      const byKey = new Map<string, number>();
      for (const r of presRows.rows) byKey.set(`${r.cliente_id}::${r.codice}`, r.id);

      let aggiornati = 0;
      let saltati = 0;
      for (const p of fonti) {
        if (!p.cliId || !p.cod) { saltati++; continue; }
        const id = byKey.get(`${p.cliId}::${p.cod}`);
        if (!id) { saltati++; continue; }
        const agente = (p.agente ?? "").trim();
        const peso = (p.peso ?? "").trim();
        const pesoTot = (p.pesotot ?? "").trim();
        const costr = (p.costr ?? "").trim();
        if (!agente && !peso && !pesoTot && !costr) { saltati++; continue; }
        await tx.execute(sql`
          UPDATE presidi SET
            agente_estinguente = CASE WHEN COALESCE(agente_estinguente,'') = '' THEN ${agente} ELSE agente_estinguente END,
            peso_kg            = CASE WHEN COALESCE(peso_kg,'')            = '' THEN ${peso}   ELSE peso_kg END,
            peso_totale_kg     = CASE WHEN COALESCE(peso_totale_kg,'')     = '' THEN ${pesoTot} ELSE peso_totale_kg END,
            costruttore        = CASE WHEN COALESCE(costruttore,'')        = '' THEN ${costr}  ELSE costruttore END,
            updated_at = NOW()
          WHERE id = ${id}
        `);
        aggiornati++;
      }
      return { aggiornati, saltati };
    });

    req.log.info({ result }, "Admin recupera-anagrafica-presidi completato");
    res.json({
      ok: true,
      message: `Aggiornati ${result.aggiornati} presidi (${result.saltati} saltati: già pieni o non trovati)`,
      ...result,
    });
  } catch (err) {
    req.log.error({ err }, "Errore admin recupera-anagrafica-presidi");
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * Propaga su ogni presidio l'ultima manutenzione effettuata e la prossima scadenza
 * derivandole dagli interventi storici. Necessario perché i presidi importati dai
 * PDF storici Brattoli hanno ultima_verifica/prossima_scadenza = NULL e non
 * compaiono nel calendario delle manutenzioni programmate.
 */
router.post("/admin/sincronizza-scadenze-presidi", requireAdmin, async (req, res): Promise<void> => {
  try {
    const result = await db.execute<{ id: number }>(sql`
      WITH ultimi AS (
        SELECT DISTINCT ON (i.presidio_id)
          i.presidio_id,
          s.data AS ult_data,
          i.prossima_scadenza AS ult_prox,
          i.esito
        FROM interventi i
        JOIN schede_manutenzione s ON s.id = i.scheda_id
        WHERE i.presidio_id IS NOT NULL
        ORDER BY i.presidio_id, s.data DESC, i.numero_progressivo DESC
      )
      UPDATE presidi p SET
        ultima_verifica = u.ult_data,
        prossima_scadenza = COALESCE(u.ult_prox, (u.ult_data + INTERVAL '6 months')::date),
        esito = CASE u.esito
                  WHEN 'ok' THEN 'CONFORME'
                  WHEN 'nc' THEN 'NON CONFORME'
                  ELSE 'VERIFICATO'
                END,
        updated_at = NOW()
      FROM ultimi u
      WHERE p.id = u.presidio_id
        AND (p.ultima_verifica IS NULL OR p.ultima_verifica < u.ult_data)
      RETURNING p.id
    `);
    const aggiornati = result.rows.length;
    req.log.info({ aggiornati }, "Admin sincronizza-scadenze-presidi completato");
    res.json({ ok: true, aggiornati, message: `Aggiornati ${aggiornati} presidi con ultima manutenzione e prossima scadenza` });
  } catch (err) {
    req.log.error({ err }, "Errore admin sincronizza-scadenze-presidi");
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
