import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { scryptSync, randomBytes } from "node:crypto";
import {
  db, pool,
  dittaTable, tecniciTable, utentiTable,
  clientiTable, presidiTable,
  presidiReiDettagliTable, presidiUesDettagliTable,
  schedeManutenzioneTable, interventiTable,
} from "@workspace/db";
import { sql } from "drizzle-orm";

const __dirname = dirname(fileURLToPath(import.meta.url));

function hashPassword(plain: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(plain, salt, 64).toString("hex");
  return `${derived}.${salt}`;
}

const MONTH_MAP: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
  gen: "01", mag: "05", giu: "06", lug: "07", ago: "08", set: "09", ott: "10", dic: "12",
};

function parseItDate(s: unknown): string | null {
  if (typeof s !== "string") return null;
  if (!s || s === "—" || s === "" || s === "undefined") return null;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const m2 = s.match(/^([A-Za-z]{3})-(\d{2,4})$/);
  if (m2) {
    const mo = MONTH_MAP[m2[1].toLowerCase()];
    if (!mo) return null;
    const yRaw = parseInt(m2[2]);
    const y = yRaw < 100 ? 2000 + yRaw : yRaw;
    const lastDay = new Date(y, parseInt(mo), 0).getDate();
    return `${y}-${mo}-${String(lastDay).padStart(2, "0")}`;
  }
  return null;
}

function parseYear(v: unknown): number | null {
  if (v == null || v === "" || v === "—") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (n < 1900 || n > 2100) return null;
  return n;
}

function s(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v === "—" ? "" : v;
  return String(v);
}

function normTipo(t: unknown): string {
  const v = s(t).toUpperCase().trim();
  // The HTML stores raw "EST"/"REI"/etc. in p.tipo; in REG it stores e.g. "🧯 Estintore"
  if (v.startsWith("EST")) return "EST";
  if (v.startsWith("REI") || v.includes("PORTA")) return "REI";
  if (v.startsWith("UES") || v.includes("USCITA")) return "UES";
  if (v.startsWith("IDR") || v.includes("IDRANTE")) return "IDR";
  if (v.startsWith("NSP") || v.includes("NASPO")) return "NSP";
  if (v.startsWith("MAN") || v.includes("MANICHETTA")) return "MAN";
  if (v.startsWith("GDP") || v.includes("GRUPPO")) return "GDP";
  if (v.startsWith("SPK") || v.includes("SPRINKLER")) return "SPK";
  if (v.startsWith("EM") || v.includes("LUCE")) return "EM";
  if (v.startsWith("PUL") || v.includes("PULSANTE")) return "PUL";
  if (v.startsWith("RIV") || v.includes("FUMO")) return "RIV";
  if (v.startsWith("RCA") || v.includes("CALORE")) return "RCA";
  if (v.startsWith("CEN") || v.includes("CENTRALE")) return "CEN";
  if (v.startsWith("EFC") || v.includes("EVACUATORE")) return "EFC";
  if (v.startsWith("SEG") || v.includes("SEGNAL")) return "SEG";
  if (v.startsWith("LIB")) return "LIB";
  return v.slice(0, 3) || "EST";
}

function normEsito(e: unknown): string {
  const v = s(e).toLowerCase();
  if (v === "ok") return "ok";
  if (v === "nc" || v.includes("non conf")) return "nc";
  if (v === "nd" || v.includes("non disp")) return "nd";
  if (v === "anom" || v.includes("anom")) return "anom";
  if (v === "exp" || v.includes("scad")) return "exp";
  return "ok";
}

function presidioEsitoFromInt(esito: string): string {
  if (esito === "ok") return "CONFORME";
  if (esito === "nc") return "NON CONFORME";
  if (esito === "anom") return "ANOMALIA";
  if (esito === "nd") return "N.D.";
  return "N.V.";
}

interface RawCli {
  ref?: string; rs?: string; paese?: string; note?: string; id?: string;
  email?: string; cpi_num?: string; tipo?: string; cpi?: string;
  piva?: string; cciaa?: string; cap?: string; ind?: string;
  presidi?: number; tel?: string; contr_scad?: string; contr?: string; stato?: string;
}
type RawPres = Record<string, unknown>;
type RawReg = Record<string, unknown>;

async function main() {
  const root = resolve(__dirname, "../..");
  const htmlPath = resolve(root, "attached_assets/FireGuard_3E_2026-05-02(1)_1777731700137.html");
  const html = readFileSync(htmlPath, "utf8");

  function extractArray(name: string): unknown[] {
    const marker = `var ${name}=[`;
    const start = html.indexOf(marker);
    if (start === -1) throw new Error(`Not found: ${name}`);
    const arrStart = start + marker.length - 1;
    let depth = 0, inStr = false, esc = false;
    for (let i = arrStart; i < html.length; i++) {
      const c = html[i];
      if (inStr) {
        if (esc) { esc = false; continue; }
        if (c === "\\") { esc = true; continue; }
        if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') { inStr = true; continue; }
      if (c === "[") depth++;
      else if (c === "]") {
        depth--;
        if (depth === 0) return JSON.parse(html.slice(arrStart, i + 1));
      }
    }
    throw new Error(`Unterminated: ${name}`);
  }

  const CLI = extractArray("CLI_DATA") as RawCli[];
  const PRES = extractArray("PRESIDI_DATA") as RawPres[];
  const REG = extractArray("REG_DATA") as RawReg[];

  console.log(`📥 Estratti: ${CLI.length} clienti, ${PRES.length} presidi, ${REG.length} interventi`);

  console.log("🧹 Pulizia database...");
  await db.execute(sql`TRUNCATE TABLE
    interventi, schede_manutenzione,
    presidi_rei_dettagli, presidi_ues_dettagli, presidi,
    clienti, tecnici, ditta
    RESTART IDENTITY CASCADE`);

  // ── 1) DITTA singleton ────────────────────────────────────────────────────
  const dittaRaw = (() => {
    const m = html.match(/let DITTA=(\{[^}]*\})/);
    return m ? JSON.parse(m[1]) : {};
  })();
  await db.insert(dittaTable).values({
    id: 1,
    ragioneSociale: dittaRaw.rs || "3E di Brattoli Pasquale",
    softwareNome: dittaRaw.sw || "3E Antincendio",
    indirizzo: dittaRaw.ind || "",
    citta: dittaRaw.cit || "",
    telefono: dittaRaw.tel || "",
    cellulare: dittaRaw.cell || "",
    email: dittaRaw.email || "",
    web: dittaRaw.web || "",
    piva: dittaRaw.piva || "",
    cciaa: dittaRaw.cciaa || "",
    dm37: dittaRaw.dm37 || "",
    certificazioni: dittaRaw.cert || "",
    logoUrl: "",
  });
  console.log("✅ Ditta inserita");

  // ── 2) TECNICI ────────────────────────────────────────────────────────────
  const tecniciSet = new Set<string>();
  for (const r of REG) {
    const tec = s(r.tec).trim();
    if (tec) tecniciSet.add(tec);
  }
  if (tecniciSet.size === 0) {
    tecniciSet.add("BRATTOLI PASQUALE");
    tecniciSet.add("BRATTOLI GIUSEPPE");
  }
  for (const nome of tecniciSet) {
    await db.insert(tecniciTable).values({ nome, qualifica: "Tecnico abilitato", attivo: true });
  }
  console.log(`✅ ${tecniciSet.size} tecnici inseriti`);

  // ── 3) CLIENTI (id text "CLI-XXX") ────────────────────────────────────────
  const cliIds = new Set<string>();
  const cliNameToId = new Map<string, string>();
  // Real clients
  for (const c of CLI) {
    if (!c.id || !c.rs) continue;
    cliIds.add(c.id);
    cliNameToId.set(c.rs.trim(), c.id);
    await db.insert(clientiTable).values({
      id: c.id,
      ragioneSociale: c.rs,
      indirizzo: s(c.ind),
      cap: s(c.cap),
      paese: s(c.paese),
      referente: s(c.ref),
      telefono: s(c.tel),
      email: s(c.email),
      piva: s(c.piva),
      cciaa: s(c.cciaa),
      cpiNumero: s(c.cpi_num),
      cpiScadenza: parseItDate(c.cpi),
      contrattoNumero: s(c.contr),
      contrattoScadenza: parseItDate(c.contr_scad),
      tipo: s(c.tipo) === "— Seleziona —" ? "" : s(c.tipo),
      stato: s(c.stato) || "ok",
      note: s(c.note),
    });
  }
  // Synthetic clients for orphan presidi/interventi (es: nomi non in CLI ma in PRES/REG)
  const orphanRefs = new Set<string>();
  for (const p of PRES) {
    const cliId = s(p.cliId);
    const cliName = s(p.cli);
    if (cliId && !cliIds.has(cliId)) orphanRefs.add(`ID:${cliId}`);
    if (!cliId && cliName && !cliNameToId.has(cliName.trim())) orphanRefs.add(`NAME:${cliName.trim()}`);
  }
  for (const r of REG) {
    const cliId = s(r.cliId);
    const cliName = s(r.cli);
    if (cliId && !cliIds.has(cliId)) orphanRefs.add(`ID:${cliId}`);
    if (!cliId && cliName && !cliNameToId.has(cliName.trim())) orphanRefs.add(`NAME:${cliName.trim()}`);
  }
  let nextSyn = 1;
  for (const ref of orphanRefs) {
    let id: string, rs: string;
    if (ref.startsWith("ID:")) {
      id = ref.slice(3);
      rs = `(Cliente legacy ${id})`;
    } else {
      id = `CLI-SYN${String(nextSyn++).padStart(3, "0")}`;
      rs = ref.slice(5);
    }
    if (cliIds.has(id)) continue;
    cliIds.add(id);
    cliNameToId.set(rs, id);
    await db.insert(clientiTable).values({
      id, ragioneSociale: rs, paese: "BITONTO (BA)", tipo: "Sconosciuto",
    });
  }
  console.log(`✅ ${cliIds.size} clienti inseriti (di cui ${orphanRefs.size} sintetici)`);

  function resolveCliId(cliId?: unknown, cliName?: unknown): string | null {
    const id = s(cliId);
    if (id && cliIds.has(id)) return id;
    const nm = s(cliName).trim();
    if (nm && cliNameToId.has(nm)) return cliNameToId.get(nm)!;
    return null;
  }

  // ── 4) PRESIDI + dettagli REI/UES ─────────────────────────────────────────
  const presKeyToId = new Map<string, number>(); // key = `${cliId}|${cod}` → presidi.id
  let presOk = 0, presSkip = 0;
  for (const p of PRES) {
    const cliId = resolveCliId(p.cliId, p.cli);
    if (!cliId) { presSkip++; continue; }
    const tipo = normTipo(p.tipo);
    const cod = s(p.cod);
    if (!cod) { presSkip++; continue; }
    if (presKeyToId.has(`${cliId}|${cod}`)) { presSkip++; continue; } // dup

    const annop = parseYear(p.annop);
    const vita = parseYear(p.vita);
    const rev = parseYear(p.rev);
    const coll = parseYear(p.coll);

    const [row] = await db.insert(presidiTable).values({
      codice: cod,
      tipo,
      clienteId: cliId,
      ubicazione: s(p.ubi),
      matricola: s(p.matr),
      costruttore: s(p.costr),
      annoProduzione: annop,
      annoVitaFine: vita,
      annoRevisione: rev,
      annoCollaudo: coll,
      ultimaVerifica: parseItDate(p.uv),
      prossimaScadenza: parseItDate(p.scad),
      esito: s(p.esito) || "N.V.",
      omologazione: s(p.omol),
      note: s(p.note),
      agenteEstinguente: s(p.agente),
      pesoKg: s(p.peso),
      pesoTotaleKg: s(p.pesotot),
    }).returning({ id: presidiTable.id });

    presKeyToId.set(`${cliId}|${cod}`, row.id);
    presOk++;

    if (tipo === "REI") {
      await db.insert(presidiReiDettagliTable).values({
        presidioId: row.id,
        tipoRei: s(p.rei_tipo),
        ante: s(p.rei_ante),
        marcaCe: s(p.rei_marcace),
        chiudiporta: s(p.rei_chiudiport),
        dinamometroLibera: s(p.rei_din_libera),
        dinamometroPressione: s(p.rei_din_press),
        viteria: s(p.rei_viteria),
        cerniere: s(p.rei_cerniere),
        ossidazione: s(p.rei_ossidaz),
        verniciatura: s(p.rei_vernic),
        guarnizioniTermoespandenti: s(p.rei_guarnterm),
        guarnizioniBattuta: s(p.rei_guarnbatt),
        coordinatoreChiusura: s(p.rei_coord),
        giocoPortaTelaio: s(p.rei_gioco),
        integritaMeccanica: s(p.rei_integrita),
        rientroScrocchi: s(p.rei_scrocchi),
        manutenzioneEseguita: s(p.rei_manut),
        barraAltezza: s(p.rei_barra_alt),
        barraLunghezza: s(p.rei_barra_lung),
      });
    } else if (tipo === "UES") {
      await db.insert(presidiUesDettagliTable).values({
        presidioId: row.id,
        dispositivo: s(p.ues_dispositivo),
        tipoUes: s(p.ues_tipo),
        ante: s(p.ues_ante),
        marcaCe: s(p.ues_marcace),
        dinamometroLibera: s(p.ues_din_libera),
        dinamometroPressione: s(p.ues_din_press),
        viteria: s(p.ues_viteria),
        cerniere: s(p.ues_cerniere),
        ossidazione: s(p.ues_ossidaz),
        verniciatura: s(p.ues_vernic),
        integritaMeccanica: s(p.ues_integrita),
        rientroScrocchi: s(p.ues_scrocchi),
        manutenzioneEseguita: s(p.ues_manut),
        barraAltezza: s(p.ues_barra_alt),
        barraLunghezza: s(p.ues_barra_lung),
      });
    }
  }
  console.log(`✅ ${presOk} presidi inseriti${presSkip ? ` (${presSkip} saltati)` : ""}`);

  // ── 5) SCHEDE MANUTENZIONE (raggruppamento per sessId) + INTERVENTI ───────
  // Group REG records by sessId (or fallback by cliId+date)
  const groups = new Map<string, RawReg[]>();
  for (const r of REG) {
    const cliId = resolveCliId(r.cliId, r.cli);
    if (!cliId) continue;
    const sessId = s(r.sessId) || `${cliId}_${s(r.d).replace(/\//g, "")}`;
    const key = `${cliId}|${sessId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  console.log(`🔗 Raggruppati ${REG.length} interventi in ${groups.size} schede di manutenzione`);

  let schedeOk = 0, intOk = 0;
  for (const [key, regs] of groups) {
    const cliId = key.split("|")[0];
    const first = regs[0];
    const data = parseItDate(first.d);
    if (!data) continue;

    const tecnico = s(first.tec) || "BRATTOLI PASQUALE";
    const tipiUnici = new Set(regs.map(r => normTipo(r.tipo)));
    const tipoScheda = tipiUnici.size === 1 ? [...tipiUnici][0] : "misto";
    const operazione = s(first.op) || "Manutenzione semestrale";
    const norma = s(first.norma);
    const noteScheda = s(first.noteScheda);
    const testoDichiarazione = s(first.testoDichiarazione);
    const testoNotaBene = s(first.testoNotaBene);

    const [scheda] = await db.insert(schedeManutenzioneTable).values({
      clienteId: cliId, data, tecnico, tipoScheda,
      operazione, norma, noteScheda, testoDichiarazione, testoNotaBene,
    }).returning({ id: schedeManutenzioneTable.id });

    schedeOk++;

    let n = 1;
    // Sort interventi within scheda by 'n' if present
    regs.sort((a, b) => Number(a.n || 0) - Number(b.n || 0));
    for (const r of regs) {
      const presId = presKeyToId.get(`${cliId}|${s(r.cod)}`) ?? null;
      const esito = normEsito(r.esito);
      await db.insert(interventiTable).values({
        schedaId: scheda.id,
        presidioId: presId,
        numeroProgressivo: n++,
        esito,
        note: s(r.note),
        prossimaScadenza: parseItDate(r.prox),
        presidioCodiceSnap: s(r.cod),
        presidioTipoSnap: normTipo(r.tipo),
        ubicazioneSnap: s(r.ubi),
        matricolaSnap: s(r.matr),
        costruttoreSnap: s(r.costr),
        annoProduzioneSnap: parseYear(r.annop),
        agenteSnap: s(r.agente),
        pesoSnap: s(r.peso),
        pesoTotaleSnap: s(r.pesotot),
        revEffettuataSnap: s(r.revEff),
        revProssimaSnap: s(r.revPross),
        collaudoEffettuatoSnap: s(r.collEff),
        vitaSnap: s(r.vita),
      });
      intOk++;
      // Update presidio with latest data from this intervento (group ordered by date in next pass)
      if (presId) {
        await db.update(presidiTable).set({
          ultimaVerifica: data,
          ...(parseItDate(r.prox) ? { prossimaScadenza: parseItDate(r.prox) } : {}),
          ...(parseYear(r.vita) ? { annoVitaFine: parseYear(r.vita) } : {}),
          esito: presidioEsitoFromInt(esito),
        }).where(sql`${presidiTable.id} = ${presId}`);
      }
    }
  }
  console.log(`✅ ${schedeOk} schede + ${intOk} interventi inseriti`);

  // ── 6) UTENTE admin ───────────────────────────────────────────────────────
  const passHash = hashPassword("fireguard2024");
  await db.insert(utentiTable).values({
    email: "admin@fireguard.it",
    passwordHash: passHash,
    nome: "Pasquale Brattoli",
    ruolo: "admin",
  }).onConflictDoUpdate({
    target: utentiTable.email,
    set: { passwordHash: passHash, nome: "Pasquale Brattoli", ruolo: "admin" },
  });
  console.log("✅ Utente admin@fireguard.it / fireguard2024");

  // ── Stats ─────────────────────────────────────────────────────────────────
  const stats = await db.execute(sql`
    SELECT
      (SELECT COUNT(*) FROM clienti)::int AS clienti,
      (SELECT COUNT(*) FROM presidi)::int AS presidi,
      (SELECT COUNT(*) FROM presidi_rei_dettagli)::int AS rei_dett,
      (SELECT COUNT(*) FROM presidi_ues_dettagli)::int AS ues_dett,
      (SELECT COUNT(*) FROM schede_manutenzione)::int AS schede,
      (SELECT COUNT(*) FROM interventi)::int AS interventi,
      (SELECT COUNT(*) FROM tecnici)::int AS tecnici
  `);
  console.log("\n📊 Stato DB:");
  console.log(stats.rows[0]);
  console.log("\n🎉 Import completato!");
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });
