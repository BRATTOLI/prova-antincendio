import { db, utentiTable, dittaTable } from "@workspace/db";
import { scrypt, randomBytes } from "crypto";
import { promisify } from "util";
import { eq } from "drizzle-orm";

const scryptAsync = promisify(scrypt);

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function seed() {
  console.log("🌱 Avvio seed database FireGuard V2...");

  // ── DITTA (riga singleton id=1) ────────────────────────
  const ditte = await db.select().from(dittaTable).limit(1);
  if (ditte.length === 0) {
    await db.insert(dittaTable).values({
      ragioneSociale: "Manutenzione Antincendio",
      indirizzo: "",
      citta: "",
      piva: "",
      telefono: "",
      email: "",
    });
    console.log("✅ Riga ditta inizializzata (configurabile da Impostazioni)");
  } else {
    console.log("ℹ️  Ditta già configurata, skip");
  }

  // ── UTENTE ADMIN DI TEST ───────────────────────────────
  const existing = await db.select().from(utentiTable).where(eq(utentiTable.email, "admin@fireguard.it"));
  if (existing.length === 0) {
    await db.insert(utentiTable).values({
      email: "admin@fireguard.it",
      passwordHash: await hashPassword("fireguard2024"),
      nome: "Amministratore",
    });
    console.log("✅ Utente admin creato: admin@fireguard.it / fireguard2024");
  } else {
    console.log("ℹ️  Utente admin già presente, skip");
  }

  console.log("🎉 Seed completato.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Errore durante il seed:", err);
  process.exit(1);
});
