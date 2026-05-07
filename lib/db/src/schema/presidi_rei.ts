import { pgTable, integer, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { presidiTable } from "./presidi";

// 1:1 con presidi.id, popolato solo per tipo='REI'
export const presidiReiDettagliTable = pgTable("presidi_rei_dettagli", {
  presidioId: integer("presidio_id").primaryKey().references(() => presidiTable.id, { onDelete: "cascade" }),
  tipoRei: text("tipo_rei").notNull().default(""),
  ante: text("ante").notNull().default(""),
  marcaCe: text("marca_ce").notNull().default(""),
  chiudiporta: text("chiudiporta").notNull().default(""),
  dinamometroLibera: text("dinamometro_libera").notNull().default(""),
  dinamometroPressione: text("dinamometro_pressione").notNull().default(""),
  viteria: text("viteria").notNull().default(""),
  cerniere: text("cerniere").notNull().default(""),
  ossidazione: text("ossidazione").notNull().default(""),
  verniciatura: text("verniciatura").notNull().default(""),
  guarnizioniTermoespandenti: text("guarnizioni_termoespandenti").notNull().default(""),
  guarnizioniBattuta: text("guarnizioni_battuta").notNull().default(""),
  coordinatoreChiusura: text("coordinatore_chiusura").notNull().default(""),
  giocoPortaTelaio: text("gioco_porta_telaio").notNull().default(""),
  integritaMeccanica: text("integrita_meccanica").notNull().default(""),
  rientroScrocchi: text("rientro_scrocchi").notNull().default(""),
  manutenzioneEseguita: text("manutenzione_eseguita").notNull().default(""),
  barraAltezza: text("barra_altezza").notNull().default(""),
  barraLunghezza: text("barra_lunghezza").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPresidioReiSchema = createInsertSchema(presidiReiDettagliTable).omit({ updatedAt: true });
export type InsertPresidioRei = z.infer<typeof insertPresidioReiSchema>;
export type PresidioRei = typeof presidiReiDettagliTable.$inferSelect;
