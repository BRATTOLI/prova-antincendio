const BASE = "/api";

const DATE_FIELDS = new Set([
  "cpiScadenza", "contrattoScadenza",
  "ultimaVerifica", "prossimaScadenza", "data",
]);

function normalizeDates<T>(input: T): T {
  if (input == null || typeof input !== "object") return input;
  if (Array.isArray(input)) return input.map(normalizeDates) as unknown as T;
  const out: Record<string, unknown> = { ...(input as Record<string, unknown>) };
  for (const k of Object.keys(out)) {
    if (DATE_FIELDS.has(k) && out[k] === "") out[k] = null;
    else if (out[k] && typeof out[k] === "object") out[k] = normalizeDates(out[k]);
  }
  return out as T;
}

async function req<T>(path: string, opts?: RequestInit): Promise<T> {
  const init: RequestInit = {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(opts?.headers || {}) },
    ...opts,
  };
  if (init.body && typeof init.body === "string") {
    try {
      const parsed = JSON.parse(init.body);
      init.body = JSON.stringify(normalizeDates(parsed));
    } catch { /* leave as-is */ }
  }
  const r = await fetch(`${BASE}${path}`, init);
  if (!r.ok) {
    const data = await r.json().catch(() => ({}));
    throw new Error(data.error || `Errore ${r.status}`);
  }
  if (r.status === 204) return undefined as T;
  return r.json();
}

export type TipoPresidio =
  | "EST" | "REI" | "UES" | "IDR" | "NSP" | "MAN" | "GDP" | "SPK"
  | "EM"  | "PUL" | "RIV" | "RCA" | "CEN" | "EFC" | "SEG" | "LIB";

export const TIPI_PRESIDIO: TipoPresidio[] = [
  "EST", "REI", "UES", "IDR", "NSP", "MAN", "GDP", "SPK",
  "EM",  "PUL", "RIV", "RCA", "CEN", "EFC", "SEG", "LIB",
];

export const tipoPresidioLabel: Record<TipoPresidio, string> = {
  EST: "Estintore",
  REI: "Porta REI",
  UES: "Uscita di sicurezza",
  IDR: "Idrante",
  NSP: "Naspo",
  MAN: "Manichetta",
  GDP: "Gruppo di pompaggio",
  SPK: "Sprinkler",
  EM:  "Luce di emergenza",
  PUL: "Pulsante allarme",
  RIV: "Rivelatore di fumo",
  RCA: "Rivelatore di calore",
  CEN: "Centrale rivelazione",
  EFC: "Evacuatore fumo",
  SEG: "Segnaletica",
  LIB: "Libero",
};

export type EsitoIntervento = "ok" | "nc" | "nd" | "anom" | "exp";

export const esitoLabel: Record<string, string> = {
  ok:   "Conforme",
  nc:   "Non conforme",
  nd:   "Non disponibile",
  anom: "Anomalia",
  exp:  "Scaduto",
};

// Deduce il "tipo scheda" leggibile dai presidi inclusi nella scheda.
// Se tutti gli interventi sono dello stesso macro-tipo restituisce un'etichetta
// specifica (es. "Estintori", "Idranti", "Porte REI"); altrimenti "Mista".
export function tipoSchedaInfo(
  interventi: { presidioTipoSnap?: string | null }[],
): { label: string; emoji: string } {
  const buckets = {
    EST: { label: "Estintori", emoji: "🧯", n: 0 },
    IDR: { label: "Idranti", emoji: "💧", n: 0 },
    REI: { label: "Porte REI", emoji: "🚪", n: 0 },
    USC: { label: "Uscite Sicurezza", emoji: "🟢", n: 0 },
    EMG: { label: "Illum. Emergenza", emoji: "💡", n: 0 },
    RIV: { label: "Rivelatori Fumo", emoji: "🔥", n: 0 },
    EVA: { label: "Evacuatori", emoji: "🌬️", n: 0 },
    SEG: { label: "Segnaletica", emoji: "🔰", n: 0 },
    OTH: { label: "Manutenzione", emoji: "🛠", n: 0 },
  };
  for (const i of interventi) {
    const raw = (i.presidioTipoSnap || "").trim();
    const t = raw.toLowerCase();
    const code = raw.toUpperCase().slice(0, 3);
    if (code === "EST" || t.includes("estint")) buckets.EST.n++;
    else if (code === "IDR" || code === "NSP" || code === "MAN" || t.includes("idrant") || t.includes("naspo") || t.includes("manichett")) buckets.IDR.n++;
    else if (code === "REI" || t.includes("rei") || t.includes("porta")) buckets.REI.n++;
    else if (code === "UES" || t.includes("uscit")) buckets.USC.n++;
    else if (code === "EM" || code === "PUL" || t.includes("emergen") || t.includes("illumin")) buckets.EMG.n++;
    else if (code === "RIV" || code === "RCA" || code === "CEN" || t.includes("rivelat") || t.includes("fumo") || t.includes("calore") || t.includes("central")) buckets.RIV.n++;
    else if (code === "EFC" || t.includes("evacuat")) buckets.EVA.n++;
    else if (code === "SEG" || t.includes("segnal")) buckets.SEG.n++;
    else buckets.OTH.n++;
  }
  const ordered = Object.values(buckets).filter(b => b.n > 0).sort((a, b) => b.n - a.n);
  if (ordered.length === 0) return { label: "Manutenzione", emoji: "🛠" };
  if (ordered.length === 1) return { label: ordered[0].label, emoji: ordered[0].emoji };
  return { label: "Mista", emoji: "📋" };
}

export const esitoColorClass: Record<string, string> = {
  ok:   "bg-emerald-500/10 border-emerald-500 text-emerald-600",
  nc:   "bg-destructive/10 border-destructive text-destructive",
  nd:   "bg-muted border-border text-muted-foreground",
  anom: "bg-amber-500/10 border-amber-500 text-amber-600",
  exp:  "bg-destructive/10 border-destructive text-destructive",
};

// ────────────────── Types ───────────────────────────────────────────
export interface Cliente {
  id: string;
  ragioneSociale: string;
  indirizzo: string;
  cap: string;
  comune: string;
  paese: string;
  referente: string;
  telefono: string;
  email: string;
  piva: string;
  cciaa: string;
  cpiNumero: string;
  cpiScadenza: string | null;
  contrattoNumero: string;
  contrattoScadenza: string | null;
  tipo: string;
  stato: string;
  note: string;
  numeroPresidi: number;
  createdAt: string;
  updatedAt: string;
}

export interface DettagliRei {
  tipoRei: string; ante: string; marcaCe: string; chiudiporta: string;
  dinamometroLibera: string; dinamometroPressione: string;
  viteria: string; cerniere: string; ossidazione: string; verniciatura: string;
  guarnizioniTermoespandenti: string; guarnizioniBattuta: string;
  coordinatoreChiusura: string; giocoPortaTelaio: string;
  integritaMeccanica: string; rientroScrocchi: string; manutenzioneEseguita: string;
  barraAltezza: string; barraLunghezza: string;
}

export interface DettagliUes {
  dispositivo: string; tipoUes: string; ante: string; marcaCe: string;
  dinamometroLibera: string; dinamometroPressione: string;
  viteria: string; cerniere: string; ossidazione: string; verniciatura: string;
  integritaMeccanica: string; rientroScrocchi: string; manutenzioneEseguita: string;
  barraAltezza: string; barraLunghezza: string;
}

export interface Presidio {
  id: number;
  codice: string;
  tipo: TipoPresidio;
  clienteId: string;
  clienteNome?: string | null;
  ubicazione: string;
  matricola: string;
  costruttore: string;
  annoProduzione: number | null;
  annoVitaFine: number | null;
  annoRevisione: number | null;
  annoCollaudo: number | null;
  ultimaVerifica: string | null;
  prossimaScadenza: string | null;
  esito: string;
  omologazione: string;
  note: string;
  agenteEstinguente: string;
  pesoKg: string;
  pesoTotaleKg: string;
  dettagliRei?: DettagliRei | null;
  dettagliUes?: DettagliUes | null;
  createdAt: string;
  updatedAt: string;
}

export interface SchedaManutenzione {
  id: number;
  clienteId: string;
  clienteNome?: string | null;
  data: string;
  tecnico: string;
  tipoScheda: string;
  operazione: string;
  norma: string;
  noteScheda: string;
  testoDichiarazione: string;
  testoNotaBene: string;
  firmataDal: string;
  firmaClienteBase64: string;
  firmaClienteData: string | null;
  numeroInterventi: number;
  createdAt: string;
}

export interface InterventoFoto {
  id: number;
  interventoId: number;
  base64: string;
  descrizione: string;
  createdAt: string;
}

export interface InterventoSnap {
  id: number;
  schedaId: number;
  presidioId: number | null;
  numeroProgressivo: number;
  esito: string;
  note: string;
  prossimaScadenza: string | null;
  presidioCodiceSnap: string;
  presidioTipoSnap: string;
  ubicazioneSnap: string;
  matricolaSnap: string;
  costruttoreSnap: string;
  annoProduzioneSnap: number | null;
  agenteSnap: string;
  pesoSnap: string;
  pesoTotaleSnap: string;
  revEffettuataSnap: string;
  revProssimaSnap: string;
  collaudoEffettuatoSnap: string;
  vitaSnap: string;
  createdAt: string;
}

export interface SchedaConInterventi {
  scheda: SchedaManutenzione;
  interventi: InterventoSnap[];
}

export interface InterventoConScheda {
  intervento: InterventoSnap;
  scheda: SchedaManutenzione;
}

export interface Tecnico {
  id: number;
  nome: string;
  qualifica: string;
  abilitazioneDm37: string;
  attivo: boolean;
  createdAt: string;
}

export interface Ditta {
  id: number;
  ragioneSociale: string;
  softwareNome: string;
  indirizzo: string;
  citta: string;
  telefono: string;
  cellulare: string;
  email: string;
  web: string;
  piva: string;
  cciaa: string;
  dm37: string;
  certificazioni: string;
  logoUrl: string;
  timbroBase64: string;
  updatedAt: string;
}

export interface DashboardStats {
  totaleClienti: number;
  totalePresidi: number;
  totaleSchede: number;
  presidiScaduti: number;
  presidiInScadenza30: number;
  presidiInScadenza90: number;
  presidiInScadenza365: number;
  estintoriFuoriVita: number;
  estintoriUltimoAnno: number;
  clientiCpiInScadenza: number;
  ultimeSchede: SchedaManutenzione[];
  presidiPerTipo: { tipo: string; count: number }[];
}

// ────────────────── API ─────────────────────────────────────────────
export const api = {
  dashboard: {
    stats: () => req<DashboardStats>("/dashboard/stats"),
  },
  clienti: {
    list:    () => req<Cliente[]>("/clienti"),
    get:     (id: string) => req<Cliente>(`/clienti/${id}`),
    create:  (data: Partial<Cliente>) => req<Cliente>("/clienti", { method: "POST", body: JSON.stringify(data) }),
    update:  (id: string, data: Partial<Cliente>) => req<Cliente>(`/clienti/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete:  (id: string) => req<void>(`/clienti/${id}`, { method: "DELETE" }),
    presidi: (id: string) => req<Presidio[]>(`/clienti/${id}/presidi`),
    schede:  (id: string) => req<SchedaConInterventi[]>(`/clienti/${id}/schede`),
  },
  presidi: {
    list:    () => req<Presidio[]>("/presidi"),
    get:     (id: number) => req<Presidio>(`/presidi/${id}`),
    storico: (id: number) => req<InterventoConScheda[]>(`/presidi/${id}/storico`),
    create:  (data: Partial<Presidio>) => req<Presidio>("/presidi", { method: "POST", body: JSON.stringify(data) }),
    update:  (id: number, data: Partial<Presidio>) => req<Presidio>(`/presidi/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete:  (id: number) => req<void>(`/presidi/${id}`, { method: "DELETE" }),
  },
  schede: {
    list:    () => req<SchedaManutenzione[]>("/schede"),
    get:     (id: number) => req<SchedaConInterventi>(`/schede/${id}`),
    create:  (data: {
      clienteId: string; data: string; tecnico: string; tipoScheda?: string;
      operazione?: string; norma?: string; noteScheda?: string;
      testoDichiarazione?: string; testoNotaBene?: string; firmataDal?: string;
      interventi: Array<{ presidioId: number | null; esito: string; note?: string; prossimaScadenza?: string | null }>;
    }) => req<SchedaConInterventi>("/schede", { method: "POST", body: JSON.stringify(data) }),
    delete:  (id: number) => req<void>(`/schede/${id}`, { method: "DELETE" }),
    firma:   (id: number, firmaClienteBase64: string, firmataDal?: string) =>
             req<{ ok: true }>(`/schede/${id}/firma`, {
               method: "PATCH",
               body: JSON.stringify({ firmaClienteBase64, firmataDal }),
             }),
    removeFirma: (id: number) => req<void>(`/schede/${id}/firma`, { method: "DELETE" }),
    foto:    (id: number) => req<InterventoFoto[]>(`/schede/${id}/foto`),
  },
  foto: {
    create: (interventoId: number, base64: string, descrizione = "") =>
            req<InterventoFoto>(`/interventi/${interventoId}/foto`, {
              method: "POST",
              body: JSON.stringify({ base64, descrizione }),
            }),
    delete: (id: number) => req<void>(`/foto/${id}`, { method: "DELETE" }),
  },
  interventi: {
    list:    () => req<InterventoConScheda[]>("/interventi"),
  },
  ditta: {
    get:    () => req<Ditta>("/ditta"),
    update: (data: Partial<Ditta>) => req<Ditta>("/ditta", { method: "PUT", body: JSON.stringify(data) }),
  },
  tecnici: {
    list:   () => req<Tecnico[]>("/tecnici"),
    create: (data: { nome: string; qualifica?: string; abilitazioneDm37?: string; attivo?: boolean }) =>
            req<Tecnico>("/tecnici", { method: "POST", body: JSON.stringify(data) }),
    delete: (id: number) => req<void>(`/tecnici/${id}`, { method: "DELETE" }),
  },
  import: {
    bulk: (data: ImportBulkBody) =>
      req<ImportBulkResult>("/import/bulk", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },
  giroTecnico: {
    get: (mese: string) => req<GiroTecnicoResponse>(`/giro-tecnico?mese=${mese}`),
  },
  ricambi: {
    list:   () => req<Ricambio[]>("/ricambi"),
    create: (data: Partial<Ricambio>) => req<Ricambio>("/ricambi", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: Partial<Ricambio>) => req<Ricambio>(`/ricambi/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id: number) => req<void>(`/ricambi/${id}`, { method: "DELETE" }),
  },
  preventivi: {
    list:   () => req<PreventivoListItem[]>("/preventivi"),
    get:    (id: number) => req<PreventivoFull>(`/preventivi/${id}`),
    create: (data: PreventivoCreateBody) => req<PreventivoFull>("/preventivi", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: PreventivoUpdateBody) => req<PreventivoFull>(`/preventivi/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id: number) => req<void>(`/preventivi/${id}`, { method: "DELETE" }),
    daScheda: (schedaId: number) => req<PreventivoFull>(`/preventivi/da-scheda/${schedaId}`, { method: "POST" }),
  },
  bi: {
    stats: () => req<BIStatsResponse>("/bi/stats"),
  },
  backup: {
    /** URL diretto per <a href> download. Sessione cookie già attiva. */
    url: () => `${BASE}/backup`,
    fetchJson: () => req<BackupPayload>("/backup"),
    restore: (payload: unknown) =>
      req<{ ok: true; stats: Record<string, number> }>("/restore", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  },
  admin: {
    importStorici: () =>
      req<{
        ok: true;
        message: string;
        schedeCreate: number;
        interventiCreati: number;
        schedeSaltate: number;
        interventiSaltati: number;
      }>("/admin/import-storici", { method: "POST" }),
    recuperaAnagraficaPresidi: () =>
      req<{
        ok: true;
        message: string;
        aggiornati: number;
        saltati: number;
      }>("/admin/recupera-anagrafica-presidi", { method: "POST" }),
    sincronizzaScadenzePresidi: () =>
      req<{
        ok: true;
        message: string;
        aggiornati: number;
      }>("/admin/sincronizza-scadenze-presidi", { method: "POST" }),
  },
};

// ────────────────── BI / Backup types ────────────────────────────────
export interface BIStatsResponse {
  totali: { clienti: number; presidi: number; schede: number; interventi: number; preventivi: number };
  interventiPerMese: { mese: string; count: number }[];
  presidiPerTipo: { tipo: string; count: number }[];
  esitiDistribuzione: { esito: string; count: number }[];
  materialiConsumati: { codice: string; descrizione: string; quantita: string; totale: string }[];
  preventiviPerStato: { stato: string; count: number; totale: string }[];
  periodoDa: string;
  periodoA: string;
}

export interface BackupPayload {
  meta: { app: string; generatedAt: string; version: number; note: string };
  ditta: unknown[];
  tecnici: unknown[];
  utenti: unknown[];
  clienti: unknown[];
  presidi: unknown[];
  presidi_rei_dettagli: unknown[];
  presidi_ues_dettagli: unknown[];
  schede_manutenzione: unknown[];
  interventi: unknown[];
  ricambi: unknown[];
  preventivi: unknown[];
  preventivi_voci: unknown[];
}

// ────────────────── Giro Tecnico types ──────────────────────────────
export interface GiroTecnicoPresidio {
  id: number; codice: string; tipo: string; ubicazione: string;
  prossimaScadenza: string | null; esito: string;
}
export interface GiroTecnicoCliente {
  clienteId: string; ragioneSociale: string; indirizzo: string;
  telefono: string; referente: string;
  presidi: GiroTecnicoPresidio[];
}
export interface GiroTecnicoZona {
  chiave: string; comune: string; cap: string;
  nClienti: number; nPresidi: number; stimaMinuti: number;
  clienti: GiroTecnicoCliente[];
}
export interface GiroTecnicoResponse {
  mese: string;
  totaleZone: number; totaleClienti: number; totalePresidi: number;
  zone: GiroTecnicoZona[];
}

// ────────────────── Ricambi / Preventivi types ──────────────────────
export interface Ricambio {
  id: number;
  codice: string;
  descrizione: string;
  unita: string;
  categoria: string;
  prezzoUnitario: string;
  attivo: string;
  createdAt: string;
  updatedAt: string;
}

export interface PreventivoListItem {
  id: number;
  numero: string;
  data: string | null;
  stato: string;
  oggetto: string;
  totaleFinale: string;
  clienteId: string;
  ragioneSociale: string;
}

export interface PreventivoVoce {
  id: number;
  preventivoId: number;
  ricambioId: number | null;
  presidioId: number | null;
  codice: string;
  descrizione: string;
  unita: string;
  quantita: string;
  prezzoUnitario: string;
  totale: string;
  motivo: string;
  createdAt: string | null;
}

export interface PreventivoFull {
  id: number;
  numero: string;
  clienteId: string;
  schedaId: number | null;
  data: string | null;
  stato: string;
  oggetto: string;
  note: string;
  iva: string;
  totaleImponibile: string;
  totaleIva: string;
  totaleFinale: string;
  cliente: Cliente;
  voci: PreventivoVoce[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PreventivoCreateBody {
  clienteId: string;
  schedaId?: number | null;
  data?: string;
  oggetto?: string;
  note?: string;
  iva?: string | number;
  voci: Array<{
    ricambioId?: number | null;
    presidioId?: number | null;
    codice?: string;
    descrizione: string;
    unita?: string;
    quantita: string | number;
    prezzoUnitario: string | number;
    motivo?: string;
  }>;
}

export interface PreventivoUpdateBody {
  oggetto?: string;
  note?: string;
  iva?: string | number;
  stato?: "bozza" | "inviato" | "accettato" | "rifiutato";
  voci?: PreventivoCreateBody["voci"];
}

// ────────────────── Import Excel types ─────────────────────────────
export interface DettagliReiImport {
  tipoRei?: string; ante?: string; marcaCe?: string; chiudiporta?: string;
  dinamometroLibera?: string; dinamometroPressione?: string;
  viteria?: string; cerniere?: string; ossidazione?: string; verniciatura?: string;
  guarnizioniTermoespandenti?: string; guarnizioniBattuta?: string;
  coordinatoreChiusura?: string; giocoPortaTelaio?: string;
  integritaMeccanica?: string; rientroScrocchi?: string;
  manutenzioneEseguita?: string; barraAltezza?: string; barraLunghezza?: string;
}

export interface DettagliUesImport {
  dispositivo?: string; tipoUes?: string; ante?: string; marcaCe?: string;
  dinamometroLibera?: string; dinamometroPressione?: string;
  viteria?: string; cerniere?: string; ossidazione?: string; verniciatura?: string;
  integritaMeccanica?: string; rientroScrocchi?: string;
  manutenzioneEseguita?: string; barraAltezza?: string; barraLunghezza?: string;
}

export interface PresidioImport {
  ubicazione?: string;
  matricola?: string;
  costruttore?: string;
  annoProduzione?: number | null;
  annoVitaFine?: number | null;
  annoRevisione?: number | null;
  annoCollaudo?: number | null;
  esito?: string;
  agenteEstinguente?: string;
  pesoKg?: string;
  pesoTotaleKg?: string;
  note?: string;
  dettagliRei?: DettagliReiImport | null;
  dettagliUes?: DettagliUesImport | null;
}

export interface ImportBulkBody {
  tipo: string;
  clienteId?: string | null;
  nuovoCliente?: {
    ragioneSociale: string;
    indirizzo?: string;
    paese?: string;
    cap?: string;
    referente?: string;
    telefono?: string;
    email?: string;
    piva?: string;
    tipo?: string;
  } | null;
  presidi: PresidioImport[];
}

export interface ImportBulkResult {
  clienteId: string;
  ragioneSociale: string;
  clienteCreato: boolean;
  inseriti: number;
  duplicatiSaltati: number;
}
