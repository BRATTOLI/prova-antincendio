import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const dittaTable = pgTable("ditta", {
  id: integer("id").primaryKey().default(1),
  ragioneSociale: text("ragione_sociale").notNull().default(""),
  softwareNome: text("software_nome").notNull().default(""),
  indirizzo: text("indirizzo").notNull().default(""),
  citta: text("citta").notNull().default(""),
  telefono: text("telefono").notNull().default(""),
  cellulare: text("cellulare").notNull().default(""),
  email: text("email").notNull().default(""),
  web: text("web").notNull().default(""),
  piva: text("piva").notNull().default(""),
  cciaa: text("cciaa").notNull().default(""),
  dm37: text("dm37").notNull().default(""),
  certificazioni: text("certificazioni").notNull().default(""),
  logoUrl: text("logo_url").notNull().default(""),
  timbroBase64: text("timbro_base64").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertDittaSchema = createInsertSchema(dittaTable).omit({ id: true, updatedAt: true });
export type InsertDitta = z.infer<typeof insertDittaSchema>;
export type Ditta = typeof dittaTable.$inferSelect;
