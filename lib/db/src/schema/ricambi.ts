import { pgTable, text, serial, numeric, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Listino ricambi/servizi per i preventivi.
// Categoria: EST, REI, UES, IDR, NSP, GEN (generico/manodopera), ecc.
export const ricambiTable = pgTable("ricambi", {
  id: serial("id").primaryKey(),
  codice: text("codice").notNull(),
  descrizione: text("descrizione").notNull(),
  unita: text("unita").notNull().default("pz"),
  categoria: text("categoria").notNull().default("GEN"),
  prezzoUnitario: numeric("prezzo_unitario", { precision: 10, scale: 2 }).notNull().default("0"),
  attivo: text("attivo").notNull().default("1"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uxRicambioCodice: uniqueIndex("ux_ricambi_codice").on(t.codice),
}));

export const insertRicambioSchema = createInsertSchema(ricambiTable).omit({
  id: true, createdAt: true, updatedAt: true,
});
export type InsertRicambio = z.infer<typeof insertRicambioSchema>;
export type Ricambio = typeof ricambiTable.$inferSelect;
