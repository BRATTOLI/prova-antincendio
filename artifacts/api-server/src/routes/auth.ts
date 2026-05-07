import { Router, type IRouter } from "express";
import { db, utentiTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { verifyPassword } from "../lib/auth";
import { LoginBody, LoginResponse, LogoutResponse, GetMeResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Email e password sono obbligatorie" });
    return;
  }
  const [u] = await db.select().from(utentiTable).where(eq(utentiTable.email, parsed.data.email.toLowerCase().trim()));
  if (!u) { res.status(401).json({ error: "Credenziali non valide" }); return; }
  const ok = await verifyPassword(u.passwordHash, parsed.data.password);
  if (!ok) { res.status(401).json({ error: "Credenziali non valide" }); return; }
  (req.session as any).userId = u.id;
  res.json(LoginResponse.parse({ id: u.id, email: u.email, nome: u.nome, ruolo: u.ruolo }));
});

router.post("/auth/logout", (req, res): void => {
  req.session.destroy(() => {});
  res.json(LogoutResponse.parse({ ok: true }));
});

router.get("/auth/me", async (req, res): Promise<void> => {
  const userId = (req.session as any).userId;
  if (!userId) { res.status(401).json({ error: "Non autenticato" }); return; }
  const [u] = await db.select().from(utentiTable).where(eq(utentiTable.id, userId));
  if (!u) { res.status(401).json({ error: "Sessione non valida" }); return; }
  res.json(GetMeResponse.parse({ id: u.id, email: u.email, nome: u.nome, ruolo: u.ruolo }));
});

export default router;
