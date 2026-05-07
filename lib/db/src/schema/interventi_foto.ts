import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { interventiTable } from "./interventi";

export const interventiFotoTable = pgTable("interventi_foto", {
  id: serial("id").primaryKey(),
  interventoId: integer("intervento_id").notNull().references(() => interventiTable.id, { onDelete: "cascade" }),
  base64: text("base64").notNull(),
  descrizione: text("descrizione").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertInterventoFotoSchema = createInsertSchema(interventiFotoTable).omit({ id: true, createdAt: true });
export type InsertInterventoFoto = z.infer<typeof insertInterventoFotoSchema>;
export type InterventoFoto = typeof interventiFotoTable.$inferSelect;
