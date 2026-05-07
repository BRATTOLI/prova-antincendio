import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "@workspace/db";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

// In produzione siamo dietro al reverse proxy di Replit (HTTPS terminato a monte).
// Senza `trust proxy` Express vede la connessione come HTTP, e i cookie con
// `secure: true` vengono scartati: il login funziona ma le richieste successive
// tornano 401 perché il cookie di sessione non viaggia.
app.set("trust proxy", 1);

const PgSession = connectPgSimple(session);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ extended: true, limit: "100mb" }));

app.use(
  session({
    store: new PgSession({
      pool,
      createTableIfMissing: false,
      tableName: "session",
    }),
    secret: (() => {
      const s = process.env.SESSION_SECRET;
      if (s && s.length > 0) return s;
      if (process.env.NODE_ENV === "production") {
        throw new Error("SESSION_SECRET environment variable is required in production");
      }
      logger.warn("SESSION_SECRET not set — using insecure development fallback");
      return "fireguard-secret-dev-change-in-prod";
    })(),
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    },
  }),
);

app.use("/api", router);

export default app;
