import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import {
  db,
  dittaTable, tecniciTable, utentiTable,
  clientiTable, presidiTable,
  presidiReiDettagliTable, presidiUesDettagliTable,
  schedeManutenzioneTable, interventiTable,
  ricambiTable, preventiviTable, preventiviVociTable,
} from "@workspace/db";
import { requireAdmin } from "../lib/middleware";

const router: IRouter = Router();

// Backup completo del DB in JSON. Tutte le tabelle applicative tranne:
//  - `interventi_foto` → escluso per default (foto base64 esplodono il file).
//    Per richieste future si può abilitare con ?includeFoto=1.
//  - `utenti.passwordHash` → mai esportato.
//  - `session` → tabella di sessione express, non rilevante.
router.get("/backup", requireAdmin, async (req, res): Promise<void> => {
  try {
    const [
      ditta, tecnici, utenti, clienti,
      presidi, presidiReiDettagli, presidiUesDettagli,
      schede, interventi,
      ricambi, preventivi, preventiviVoci,
    ] = await Promise.all([
      db.select().from(dittaTable),
      db.select().from(tecniciTable),
      db.select({
        id: utentiTable.id,
        nome: utentiTable.nome,
        email: utentiTable.email,
        ruolo: utentiTable.ruolo,
        tecnicoId: utentiTable.tecnicoId,
        createdAt: utentiTable.createdAt,
      }).from(utentiTable),
      db.select().from(clientiTable),
      db.select().from(presidiTable),
      db.select().from(presidiReiDettagliTable),
      db.select().from(presidiUesDettagliTable),
      db.select().from(schedeManutenzioneTable),
      db.select().from(interventiTable),
      db.select().from(ricambiTable),
      db.select().from(preventiviTable),
      db.select().from(preventiviVociTable),
    ]);

    const payload = {
      meta: {
        app: "FireGuard Manager V2",
        generatedAt: new Date().toISOString(),
        version: 2,
        note: "Backup completo. Foto interventi escluse per dimensione.",
      },
      ditta,
      tecnici,
      utenti,
      clienti,
      presidi,
      presidi_rei_dettagli: presidiReiDettagli,
      presidi_ues_dettagli: presidiUesDettagli,
      schede_manutenzione: schede,
      interventi,
      ricambi,
      preventivi,
      preventivi_voci: preventiviVoci,
    };

    const filename = `fireguard-backup-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    req.log.error({ err }, "Errore backup");
    res.status(500).json({ error: (err as Error).message });
  }
});

// Restore di un backup completo. Sovrascrive TUTTI i dati applicativi.
// Mantiene gli utenti esistenti (per non perdere il login admin in produzione)
// a meno che `includeUsers=true` nel payload.
router.post("/restore", requireAdmin, async (req, res): Promise<void> => {
  const payload = req.body as Record<string, unknown>;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    res.status(400).json({ error: "Payload mancante o non valido" });
    return;
  }
  // Validazione struttura minimale: deve avere almeno qualcuna delle chiavi note
  const KNOWN_KEYS = [
    "ditta","tecnici","utenti","clienti","presidi",
    "presidi_rei_dettagli","presidi_ues_dettagli",
    "schede_manutenzione","interventi","ricambi","preventivi","preventivi_voci",
  ];
  const matchedKeys = KNOWN_KEYS.filter((k) => Array.isArray(payload[k]));
  if (matchedKeys.length === 0) {
    res.status(400).json({ error: "Il file non sembra un backup FireGuard valido (nessuna tabella riconosciuta)" });
    return;
  }
  const includeUsers = payload.includeUsers === true;

  const arr = (k: string): any[] => Array.isArray(payload[k]) ? (payload[k] as any[]) : [];

  // Drizzle pg-core richiede Date per le colonne `timestamp`. Il backup JSON
  // contiene stringhe ISO. Converto in-place tutti i campi timestamp noti.
  const TS_FIELDS = new Set([
    "createdAt", "updatedAt", "firmaClienteData",
  ]);
  const fixTs = <T extends Record<string, any>>(rows: T[]): T[] =>
    rows.map((r) => {
      const out: any = { ...r };
      for (const k of TS_FIELDS) {
        if (out[k] != null && typeof out[k] === "string") out[k] = new Date(out[k]);
      }
      return out;
    });

  const ditta = arr("ditta");
  const tecnici = arr("tecnici");
  const utenti = arr("utenti");
  const clienti = arr("clienti");
  const presidi = arr("presidi");
  const presidiRei = arr("presidi_rei_dettagli");
  const presidiUes = arr("presidi_ues_dettagli");
  const schede = arr("schede_manutenzione");
  const interventi = arr("interventi");
  const ricambi = arr("ricambi");
  const preventivi = arr("preventivi");
  const preventiviVoci = arr("preventivi_voci");

  try {
    const stats = await db.transaction(async (tx) => {
      // Cancella in ordine inverso alle FK (i CASCADE coprono comunque)
      await tx.execute(sql`DELETE FROM preventivi_voci`);
      await tx.execute(sql`DELETE FROM preventivi`);
      await tx.execute(sql`DELETE FROM ricambi`);
      await tx.execute(sql`DELETE FROM interventi_foto`);
      await tx.execute(sql`DELETE FROM interventi`);
      await tx.execute(sql`DELETE FROM schede_manutenzione`);
      await tx.execute(sql`DELETE FROM presidi_rei_dettagli`);
      await tx.execute(sql`DELETE FROM presidi_ues_dettagli`);
      await tx.execute(sql`DELETE FROM presidi`);
      await tx.execute(sql`DELETE FROM clienti`);
      await tx.execute(sql`DELETE FROM ditta`);
      if (includeUsers) {
        await tx.execute(sql`DELETE FROM utenti`);
        await tx.execute(sql`DELETE FROM tecnici`);
      } else {
        // Anche senza sovrascrivere utenti, ricarico i tecnici (con stessi id se possibile)
        await tx.execute(sql`UPDATE utenti SET tecnico_id = NULL`);
        await tx.execute(sql`DELETE FROM tecnici`);
      }

      // INSERT in ordine FK
      if (ditta.length > 0) await tx.insert(dittaTable).values(fixTs(ditta) as any);
      if (tecnici.length > 0) await tx.insert(tecniciTable).values(fixTs(tecnici) as any);
      if (includeUsers && utenti.length > 0) {
        await tx.insert(utentiTable).values(fixTs(utenti.map((u: any) => ({
          ...u,
          passwordHash: u.passwordHash ?? "RESTORE_NEEDS_PASSWORD_RESET",
        }))) as any);
      }
      if (clienti.length > 0) await tx.insert(clientiTable).values(fixTs(clienti) as any);
      if (presidi.length > 0) await tx.insert(presidiTable).values(fixTs(presidi) as any);
      if (presidiRei.length > 0) await tx.insert(presidiReiDettagliTable).values(fixTs(presidiRei) as any);
      if (presidiUes.length > 0) await tx.insert(presidiUesDettagliTable).values(fixTs(presidiUes) as any);
      if (schede.length > 0) await tx.insert(schedeManutenzioneTable).values(fixTs(schede) as any);
      if (interventi.length > 0) await tx.insert(interventiTable).values(fixTs(interventi) as any);
      if (ricambi.length > 0) await tx.insert(ricambiTable).values(fixTs(ricambi) as any);
      if (preventivi.length > 0) await tx.insert(preventiviTable).values(fixTs(preventivi) as any);
      if (preventiviVoci.length > 0) await tx.insert(preventiviVociTable).values(fixTs(preventiviVoci) as any);

      // Reset sequenze ai valori massimi
      const seqs = [
        ["presidi", "id"], ["tecnici", "id"], ["utenti", "id"],
        ["schede_manutenzione", "id"], ["interventi", "id"],
        ["interventi_foto", "id"], ["ricambi", "id"],
        ["preventivi", "id"], ["preventivi_voci", "id"],
      ] as const;
      for (const [t, c] of seqs) {
        await tx.execute(sql.raw(
          `SELECT setval(pg_get_serial_sequence('${t}', '${c}'), GREATEST((SELECT COALESCE(MAX(${c}), 0) FROM ${t}), 1))`
        ));
      }

      return {
        ditta: ditta.length,
        tecnici: tecnici.length,
        utenti: includeUsers ? utenti.length : 0,
        clienti: clienti.length,
        presidi: presidi.length,
        presidi_rei_dettagli: presidiRei.length,
        presidi_ues_dettagli: presidiUes.length,
        schede_manutenzione: schede.length,
        interventi: interventi.length,
        ricambi: ricambi.length,
        preventivi: preventivi.length,
        preventivi_voci: preventiviVoci.length,
      };
    });

    req.log.info({ stats }, "Restore completato");
    res.json({ ok: true, stats });
  } catch (err) {
    req.log.error({ err }, "Errore restore");
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
