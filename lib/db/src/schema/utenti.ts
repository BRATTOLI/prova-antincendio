import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { tecniciTable } from "./tecnici";

export const utentiTable = pgTable("utenti", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  nome: text("nome").notNull(),
  ruolo: text("ruolo").notNull().default("admin"),
  tecnicoId: integer("tecnico_id").references(() => tecniciTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUtenteSchema = createInsertSchema(utentiTable).omit({ id: true, createdAt: true });
export type InsertUtente = z.infer<typeof insertUtenteSchema>;
export type Utente = typeof utentiTable.$inferSelect;
