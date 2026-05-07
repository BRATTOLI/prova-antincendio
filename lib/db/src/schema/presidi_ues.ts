import { pgTable, integer, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { presidiTable } from "./presidi";

// 1:1 con presidi.id, popolato solo per tipo='UES'
export const presidiUesDettagliTable = pgTable("presidi_ues_dettagli", {
  presidioId: integer("presidio_id").primaryKey().references(() => presidiTable.id, { onDelete: "cascade" }),
  dispositivo: text("dispositivo").notNull().default(""),
  tipoUes: text("tipo_ues").notNull().default(""),
  ante: text("ante").notNull().default(""),
  marcaCe: text("marca_ce").notNull().default(""),
  dinamometroLibera: text("dinamometro_libera").notNull().default(""),
  dinamometroPressione: text("dinamometro_pressione").notNull().default(""),
  viteria: text("viteria").notNull().default(""),
  cerniere: text("cerniere").notNull().default(""),
  ossidazione: text("ossidazione").notNull().default(""),
  verniciatura: text("verniciatura").notNull().default(""),
  integritaMeccanica: text("integrita_meccanica").notNull().default(""),
  rientroScrocchi: text("rientro_scrocchi").notNull().default(""),
  manutenzioneEseguita: text("manutenzione_eseguita").notNull().default(""),
  barraAltezza: text("barra_altezza").notNull().default(""),
  barraLunghezza: text("barra_lunghezza").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPresidioUesSchema = createInsertSchema(presidiUesDettagliTable).omit({ updatedAt: true });
export type InsertPresidioUes = z.infer<typeof insertPresidioUesSchema>;
export type PresidioUes = typeof presidiUesDettagliTable.$inferSelect;
