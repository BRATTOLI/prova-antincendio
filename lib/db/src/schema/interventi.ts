import { pgTable, text, serial, integer, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { presidiTable } from "./presidi";
import { schedeManutenzioneTable } from "./schede_manutenzione";

// Una riga per ogni presidio dentro la scheda di manutenzione
export const interventiTable = pgTable("interventi", {
  id: serial("id").primaryKey(),
  schedaId: integer("scheda_id").notNull().references(() => schedeManutenzioneTable.id, { onDelete: "cascade" }),
  presidioId: integer("presidio_id").references(() => presidiTable.id, { onDelete: "set null" }),
  numeroProgressivo: integer("numero_progressivo").notNull().default(1),
  esito: text("esito").notNull().default("ok"),
  note: text("note").notNull().default(""),
  prossimaScadenza: date("prossima_scadenza"),
  // Snapshot al momento dell'intervento (storico immutabile)
  presidioCodiceSnap: text("presidio_codice_snap").notNull().default(""),
  presidioTipoSnap: text("presidio_tipo_snap").notNull().default(""),
  ubicazioneSnap: text("ubicazione_snap").notNull().default(""),
  matricolaSnap: text("matricola_snap").notNull().default(""),
  costruttoreSnap: text("costruttore_snap").notNull().default(""),
  annoProduzioneSnap: integer("anno_produzione_snap"),
  agenteSnap: text("agente_snap").notNull().default(""),
  pesoSnap: text("peso_snap").notNull().default(""),
  pesoTotaleSnap: text("peso_totale_snap").notNull().default(""),
  revEffettuataSnap: text("rev_effettuata_snap").notNull().default(""),
  revProssimaSnap: text("rev_prossima_snap").notNull().default(""),
  collaudoEffettuatoSnap: text("collaudo_effettuato_snap").notNull().default(""),
  vitaSnap: text("vita_snap").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertInterventoSchema = createInsertSchema(interventiTable).omit({ id: true, createdAt: true });
export type InsertIntervento = z.infer<typeof insertInterventoSchema>;
export type Intervento = typeof interventiTable.$inferSelect;
