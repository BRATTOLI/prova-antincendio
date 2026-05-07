import { pgTable, text, serial, integer, numeric, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { clientiTable } from "./clienti";
import { schedeManutenzioneTable } from "./schede_manutenzione";

// Preventivo testata. Generato spesso da una scheda di manutenzione (anomalie).
export const preventiviTable = pgTable("preventivi", {
  id: serial("id").primaryKey(),
  numero: text("numero").notNull(),                                         // es. "PREV-2026-001"
  clienteId: text("cliente_id").notNull().references(() => clientiTable.id, { onDelete: "cascade" }),
  schedaId: integer("scheda_id").references(() => schedeManutenzioneTable.id, { onDelete: "set null" }),
  data: date("data").notNull(),
  stato: text("stato").notNull().default("bozza"),                          // bozza | inviato | accettato | rifiutato
  oggetto: text("oggetto").notNull().default("Preventivo manutenzione antincendio"),
  note: text("note").notNull().default(""),
  totaleImponibile: numeric("totale_imponibile", { precision: 10, scale: 2 }).notNull().default("0"),
  iva: numeric("iva", { precision: 5, scale: 2 }).notNull().default("22"),
  totaleIva: numeric("totale_iva", { precision: 10, scale: 2 }).notNull().default("0"),
  totaleFinale: numeric("totale_finale", { precision: 10, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPreventivoSchema = createInsertSchema(preventiviTable).omit({
  id: true, createdAt: true, updatedAt: true,
});
export type InsertPreventivo = z.infer<typeof insertPreventivoSchema>;
export type Preventivo = typeof preventiviTable.$inferSelect;
