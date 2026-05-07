import type { Request, Response, NextFunction } from "express";
import { db, utentiTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!(req.session as any).userId) {
    res.status(401).json({ error: "Non autenticato" });
    return;
  }
  next();
}

/** Richiede sessione attiva + ruolo "admin". Usato per operazioni sensibili
 *  (es. backup completo del DB). Fa una singola query su `utenti`. */
export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = (req.session as any).userId as number | undefined;
  if (!userId) {
    res.status(401).json({ error: "Non autenticato" });
    return;
  }
  const [u] = await db
    .select({ ruolo: utentiTable.ruolo })
    .from(utentiTable)
    .where(eq(utentiTable.id, userId));
  if (!u || u.ruolo !== "admin") {
    res.status(403).json({ error: "Accesso negato — richiesto ruolo admin" });
    return;
  }
  next();
}

export function isoDate(v: Date | string | null | undefined): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v;
  return v.toISOString();
}

export function dateOnly(v: Date | string | null | undefined): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v.slice(0, 10);
  return v.toISOString().slice(0, 10);
}
