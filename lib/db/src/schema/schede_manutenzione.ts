import { pgTable, text, serial, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { clientiTable } from "./clienti";

// La "scheda semestrale" che raggruppa N interventi su un cliente in una visita
export const schedeManutenzioneTable = pgTable("schede_manutenzione", {
  id: serial("id").primaryKey(),
  clienteId: text("cliente_id").notNull().references(() => clientiTable.id, { onDelete: "cascade" }),
  data: date("data").notNull(),
  tecnico: text("tecnico").notNull().default(""),
  tipoScheda: text("tipo_scheda").notNull().default("misto"),
  operazione: text("operazione").notNull().default(""),
  norma: text("norma").notNull().default(""),
  noteScheda: text("note_scheda").notNull().default(""),
  testoDichiarazione: text("testo_dichiarazione").notNull().default(""),
  testoNotaBene: text("testo_nota_bene").notNull().default(""),
  firmataDal: text("firmata_dal").notNull().default(""),
  firmaClienteBase64: text("firma_cliente_base64").notNull().default(""),
  firmaClienteData: timestamp("firma_cliente_data", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSchedaManutenzioneSchema = createInsertSchema(schedeManutenzioneTable).omit({ id: true, createdAt: true });
export type InsertSchedaManutenzione = z.infer<typeof insertSchedaManutenzioneSchema>;
export type SchedaManutenzione = typeof schedeManutenzioneTable.$inferSelect;
