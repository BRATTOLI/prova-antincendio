import { pgTable, text, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const clientiTable = pgTable("clienti", {
  id: text("id").primaryKey(),
  ragioneSociale: text("ragione_sociale").notNull(),
  indirizzo: text("indirizzo").notNull().default(""),
  cap: text("cap").notNull().default(""),
  comune: text("comune").notNull().default(""),
  paese: text("paese").notNull().default(""),
  referente: text("referente").notNull().default(""),
  telefono: text("telefono").notNull().default(""),
  email: text("email").notNull().default(""),
  piva: text("piva").notNull().default(""),
  cciaa: text("cciaa").notNull().default(""),
  cpiNumero: text("cpi_numero").notNull().default(""),
  cpiScadenza: date("cpi_scadenza"),
  contrattoNumero: text("contratto_numero").notNull().default(""),
  contrattoScadenza: date("contratto_scadenza"),
  tipo: text("tipo").notNull().default(""),
  stato: text("stato").notNull().default("ok"),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertClienteSchema = createInsertSchema(clientiTable).omit({ createdAt: true, updatedAt: true });
export type InsertCliente = z.infer<typeof insertClienteSchema>;
export type Cliente = typeof clientiTable.$inferSelect;
