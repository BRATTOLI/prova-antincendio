/**
 * Riferimento normativo D.M. 1° settembre 2021 + UNI di settore
 * Fonte: file HTML originale FireGuard 3E + UNI 9994-1:2024
 *
 * Mantenere allineato con TIPI_PRESIDIO in lib/db/src/schema/presidi.ts.
 * Tutto centralizzato qui — il manuale autoaggiornabile e i calcoli usano
 * questa stessa fonte.
 */

export type TipoOperazione =
  | "4.4"  // Sorveglianza (mensile)
  | "4.5"  // Controllo periodico (semestrale)
  | "4.6"  // Revisione programmata
  | "4.7"  // Collaudo
  | "4.8"  // Manutenzione straordinaria
  | "4.9"; // Verifica periodica

export interface OperazioneInfo {
  codice: TipoOperazione;
  label: string;
  periodicitaMesi: number;
  esecutore: string;
}

export const OPERAZIONI_EST: OperazioneInfo[] = [
  { codice: "4.4", label: "Sorveglianza",            periodicitaMesi: 1,   esecutore: "Personale incaricato" },
  { codice: "4.5", label: "Controllo periodico",     periodicitaMesi: 6,   esecutore: "Tecnico abilitato" },
  { codice: "4.6", label: "Revisione programmata",   periodicitaMesi: 60,  esecutore: "Tecnico abilitato" },   // 5 anni — UNI 9994-1:2024
  { codice: "4.7", label: "Collaudo bombola",        periodicitaMesi: 120, esecutore: "Centro autorizzato" }, // 10 anni
  { codice: "4.8", label: "Manutenzione straord.",   periodicitaMesi: 6,   esecutore: "Tecnico abilitato" },
  { codice: "4.9", label: "Verifica periodica",      periodicitaMesi: 6,   esecutore: "Tecnico abilitato" },
];

export interface TipoPresidioInfo {
  codice: string;
  nome: string;
  norma: string;
  controlloPeriodicoMesi: number;
  fineVitaAnni?: number;
  revisioneAnni?: number;
  collaudoAnni?: number;
  note?: string;
}

/**
 * Periodicità di controllo periodico (manutenzione di base) per tipo presidio.
 * Allineato a UNI di riferimento e D.M. 01/09/2021.
 */
export const TIPI_PRESIDIO_INFO: Record<string, TipoPresidioInfo> = {
  EST: { codice: "EST", nome: "Estintori",                    norma: "UNI 9994-1:2024",  controlloPeriodicoMesi: 6,  fineVitaAnni: 18, revisioneAnni: 5, collaudoAnni: 10, note: "Sorveglianza mensile · Controllo semestrale · Revisione 5 anni · Collaudo 10 anni · Vita 18 anni" },
  IDR: { codice: "IDR", nome: "Idranti UNI 45/70",            norma: "UNI 10779",        controlloPeriodicoMesi: 6,                                                       note: "Controllo semestrale + verifica annuale completa con prova di portata e pressione" },
  NSP: { codice: "NSP", nome: "Naspi DN25",                   norma: "UNI EN 671-3",     controlloPeriodicoMesi: 6,                                                       note: "Controllo semestrale art.3.2 · prova di srotolamento e portata" },
  MAN: { codice: "MAN", nome: "Manichette",                   norma: "UNI EN 14540",     controlloPeriodicoMesi: 6,                                       collaudoAnni: 5, note: "Prova idraulica ogni 5 anni a 12 bar (UNI 9487)" },
  GDP: { codice: "GDP", nome: "Gruppo pressurizzazione",      norma: "UNI EN 12845",     controlloPeriodicoMesi: 6,                                                       note: "Manutenzione semestrale + prova settimanale di avviamento" },
  SPK: { codice: "SPK", nome: "Sprinkler",                    norma: "UNI EN 12845",     controlloPeriodicoMesi: 6,                                                       note: "Controllo semestrale, verifica trimestrale flussostati" },
  REI: { codice: "REI", nome: "Porte REI",                    norma: "UNI 11473-1",      controlloPeriodicoMesi: 12,                                                      note: "Verifica annuale · controllo cerniere, maniglione, autochiusura" },
  UES: { codice: "UES", nome: "Uscite di sicurezza",          norma: "UNI EN 179/1125",  controlloPeriodicoMesi: 12,                                                      note: "Verifica annuale del dispositivo di apertura" },
  EM:  { codice: "EM",  nome: "Luci di emergenza",            norma: "UNI EN 50172",     controlloPeriodicoMesi: 6,                                                       note: "Test funzionale semestrale · test autonomia annuale" },
  PUL: { codice: "PUL", nome: "Pulsanti di emergenza",        norma: "UNI EN 54-11",     controlloPeriodicoMesi: 6,                                                       note: "Verifica funzionale semestrale" },
  RIV: { codice: "RIV", nome: "Rivelatori di fumo",           norma: "UNI EN 54-7",      controlloPeriodicoMesi: 6,                                                       note: "Manutenzione semestrale UNI 11224" },
  RCA: { codice: "RCA", nome: "Rivelatori di calore",         norma: "UNI EN 54-5",      controlloPeriodicoMesi: 6,                                                       note: "Manutenzione semestrale UNI 11224" },
  CEN: { codice: "CEN", nome: "Centrale rivelazione",         norma: "UNI EN 54-2",      controlloPeriodicoMesi: 6,                                                       note: "Verifica semestrale + check batterie" },
  EFC: { codice: "EFC", nome: "Evacuatori fumo e calore",     norma: "UNI 9494-3",       controlloPeriodicoMesi: 12,                                                      note: "Manutenzione annuale UNI 9494-3" },
  SEG: { codice: "SEG", nome: "Segnaletica di sicurezza",     norma: "ISO 7010",         controlloPeriodicoMesi: 12,                                                      note: "Verifica visiva annuale leggibilità e integrità" },
  LIB: { codice: "LIB", nome: "Manutenzione generica",        norma: "—",                controlloPeriodicoMesi: 6,                                                       note: "Operazione libera definita dal tecnico" },
};

/** Lista ordinata per il manuale e i selettori. */
export const TIPI_PRESIDIO_LIST: TipoPresidioInfo[] = Object.values(TIPI_PRESIDIO_INFO);

/**
 * Calcola la prossima scadenza dato la data dell'intervento, il tipo presidio
 * e (opzionalmente) il tipo di operazione. Riproduce esattamente la logica
 * del file HTML originale `calcolaProssimaScadDaTipoAtt`.
 *
 * Regola: la data viene sempre portata all'ultimo giorno del mese.
 */
export function calcolaProssimaScadenza(
  dataIntervento: string | Date,
  tipoPresidio: string,
  tipoOperazione: TipoOperazione = "4.5",
): string {
  const d = dataIntervento instanceof Date ? new Date(dataIntervento.getTime()) : new Date(dataIntervento);
  if (isNaN(d.getTime())) return "";

  const info = TIPI_PRESIDIO_INFO[tipoPresidio.toUpperCase()];
  if (!info) {
    // eslint-disable-next-line no-console
    console.warn(`[normativa] Tipo presidio sconosciuto "${tipoPresidio}", uso default semestrale (6 mesi).`);
  }

  let mesi: number;
  if (tipoOperazione === "4.6") {
    // Revisione programmata: applicabile solo se il tipo presidio la prevede
    // (estintori 5 anni, manichette 5 anni). Altrimenti fallback al controllo periodico
    // del tipo (un REI a cui dichiari "revisione" non diventa magicamente 5 anni).
    mesi = info?.revisioneAnni ? info.revisioneAnni * 12 : (info?.controlloPeriodicoMesi ?? 6);
  } else if (tipoOperazione === "4.7") {
    // Collaudo: estintori 10 anni, manichette 5 anni. Per altri tipi torna al controllo periodico.
    mesi = info?.collaudoAnni ? info.collaudoAnni * 12 : (info?.controlloPeriodicoMesi ?? 6);
  } else {
    mesi = info?.controlloPeriodicoMesi ?? 6;
  }

  d.setMonth(d.getMonth() + mesi);
  // Ultimo giorno del mese (più flessibile per la pianificazione)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const yyyy = lastDay.getFullYear();
  const mm = String(lastDay.getMonth() + 1).padStart(2, "0");
  const dd = String(lastDay.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Calcola l'anno di fine vita (UNI 9994-1:2024 = anno produzione + 18 per estintori).
 */
export function calcolaFineVita(annoProduzione: number, tipoPresidio: string): number | null {
  const info = TIPI_PRESIDIO_INFO[tipoPresidio.toUpperCase()];
  if (!info?.fineVitaAnni) return null;
  if (!Number.isFinite(annoProduzione) || annoProduzione < 1980) return null;
  return annoProduzione + info.fineVitaAnni;
}

/**
 * Calcola il prossimo anno di revisione programmata da fare.
 * Per estintori: ultima revisione (o anno produzione) + 5 anni.
 */
export function calcolaProssimaRevisione(
  annoUltimaRevisione: number | null | undefined,
  annoProduzione: number | null | undefined,
  tipoPresidio: string,
): number | null {
  const info = TIPI_PRESIDIO_INFO[tipoPresidio.toUpperCase()];
  if (!info?.revisioneAnni) return null;
  const base = annoUltimaRevisione ?? annoProduzione ?? null;
  if (!base || !Number.isFinite(base)) return null;
  return base + info.revisioneAnni;
}
