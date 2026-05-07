import { pgTable, text, serial, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { preventiviTable } from "./preventivi";
import { ricambiTable } from "./ricambi";
import { presidiTable } from "./presidi";

// Riga di un preventivo: una voce per ricambio/servizio (auto-generata da
// un'anomalia su un presidio o aggiunta manualmente).
export const preventiviVociTable = pgTable("preventivi_voci", {
  id: serial("id").primaryKey(),
  preventivoId: integer("preventivo_id").notNull().references(() => preventiviTable.id, { onDelete: "cascade" }),
  ricambioId: integer("ricambio_id").references(() => ricambiTable.id, { onDelete: "set null" }),
  presidioId: integer("presidio_id").references(() => presidiTable.id, { onDelete: "set null" }),
  codice: text("codice").notNull().default(""),                              // snapshot codice ricambio
  descrizione: text("descrizione").notNull(),
  unita: text("unita").notNull().default("pz"),
  quantita: numeric("quantita", { precision: 10, scale: 2 }).notNull().default("1"),
  prezzoUnitario: numeric("prezzo_unitario", { precision: 10, scale: 2 }).notNull().default("0"),
  totale: numeric("totale", { precision: 10, scale: 2 }).notNull().default("0"),
  motivo: text("motivo").notNull().default(""),                              // es. "Anomalia EST n. EST-001"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPreventivoVoceSchema = createInsertSchema(preventiviVociTable).omit({
  id: true, createdAt: true,
});
export type InsertPreventivoVoce = z.infer<typeof insertPreventivoVoceSchema>;
export type PreventivoVoce = typeof preventiviVociTable.$inferSelect;
