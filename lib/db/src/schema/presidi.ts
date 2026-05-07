import { pgTable, text, serial, integer, date, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { clientiTable } from "./clienti";

export const TIPI_PRESIDIO = [
  "EST", "REI", "UES", "IDR", "NSP", "MAN", "GDP", "SPK",
  "EM", "PUL", "RIV", "RCA", "CEN", "EFC", "SEG", "LIB",
] as const;

export const presidiTable = pgTable("presidi", {
  id: serial("id").primaryKey(),
  codice: text("codice").notNull(),
  tipo: text("tipo").notNull(),
  clienteId: text("cliente_id").notNull().references(() => clientiTable.id, { onDelete: "cascade" }),
  ubicazione: text("ubicazione").notNull().default(""),
  matricola: text("matricola").notNull().default(""),
  costruttore: text("costruttore").notNull().default(""),
  annoProduzione: integer("anno_produzione"),
  annoVitaFine: integer("anno_vita_fine"),
  annoRevisione: integer("anno_revisione"),
  annoCollaudo: integer("anno_collaudo"),
  ultimaVerifica: date("ultima_verifica"),
  prossimaScadenza: date("prossima_scadenza"),
  esito: text("esito").notNull().default("N.V."),
  omologazione: text("omologazione").notNull().default(""),
  note: text("note").notNull().default(""),
  // Solo EST/IDR/NSP
  agenteEstinguente: text("agente_estinguente").notNull().default(""),
  pesoKg: text("peso_kg").notNull().default(""),
  pesoTotaleKg: text("peso_totale_kg").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uxClienteCodice: uniqueIndex("ux_presidi_cliente_codice").on(t.clienteId, t.codice),
}));

export const insertPresidioSchema = createInsertSchema(presidiTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPresidio = z.infer<typeof insertPresidioSchema>;
export type Presidio = typeof presidiTable.$inferSelect;
