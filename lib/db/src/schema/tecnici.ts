import { pgTable, text, serial, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tecniciTable = pgTable("tecnici", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  qualifica: text("qualifica").notNull().default(""),
  abilitazioneDm37: text("abilitazione_dm37").notNull().default(""),
  attivo: boolean("attivo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertTecnicoSchema = createInsertSchema(tecniciTable).omit({ id: true, createdAt: true });
export type InsertTecnico = z.infer<typeof insertTecnicoSchema>;
export type Tecnico = typeof tecniciTable.$inferSelect;
