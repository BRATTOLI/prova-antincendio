import { format, parseISO, isValid, differenceInDays } from "date-fns";
import { it } from "date-fns/locale";

export function formatDateIT(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = typeof dateStr === "string" ? parseISO(dateStr) : new Date(dateStr);
    if (!isValid(d)) return "—";
    return format(d, "dd/MM/yyyy", { locale: it });
  } catch {
    return "—";
  }
}

export function formatDateTimeIT(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = parseISO(dateStr);
    if (!isValid(d)) return "—";
    return format(d, "dd/MM/yyyy HH:mm", { locale: it });
  } catch {
    return "—";
  }
}

export type ScadenzaStatus = "scaduto" | "urgente" | "attenzione" | "ok";

export function scadenzaStatus(dateStr: string | null | undefined): ScadenzaStatus {
  if (!dateStr) return "scaduto";
  const d = new Date(dateStr);
  if (!isValid(d)) return "scaduto";
  const days = differenceInDays(d, new Date());
  if (days < 0) return "scaduto";
  if (days <= 30) return "urgente";
  if (days <= 90) return "attenzione";
  return "ok";
}

export function scadenzaLabel(status: ScadenzaStatus): string {
  switch (status) {
    case "scaduto": return "Scaduto";
    case "urgente": return "Entro 30gg";
    case "attenzione": return "Entro 90gg";
    case "ok": return "Regolare";
  }
}

export function scadenzaColor(status: ScadenzaStatus): string {
  switch (status) {
    case "scaduto": return "text-destructive";
    case "urgente": return "text-amber-500";
    case "attenzione": return "text-yellow-500";
    case "ok": return "text-emerald-500";
  }
}

export function scadenzaBadgeVariant(status: ScadenzaStatus): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "scaduto": return "destructive";
    case "urgente": return "destructive";
    case "attenzione": return "outline";
    case "ok": return "secondary";
  }
}

/**
 * Livello scadenza graduale (ispirato all'originale Brattoli):
 *   0 = scaduto (rosso scuro)
 *   1 = entro 1 mese (rosso)
 *   2 = entro 3 mesi (arancio scuro)
 *   3 = entro 6 mesi (arancio)
 *   4 = entro 9 mesi (giallo)
 *   5 = entro 12 mesi (giallo chiaro)
 *   6 = oltre 12 mesi / regolare (verde)
 *   -1 = nessuna data
 */
export type ScadenzaLevel = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6;

export function scadenzaLevel(dateStr: string | null | undefined): ScadenzaLevel {
  if (!dateStr) return -1;
  const d = new Date(dateStr);
  if (!isValid(d)) return -1;
  const days = differenceInDays(d, new Date());
  if (days < 0) return 0;
  if (days <= 30) return 1;
  if (days <= 90) return 2;
  if (days <= 180) return 3;
  if (days <= 270) return 4;
  if (days <= 365) return 5;
  return 6;
}

export function mesiAllaScadenza(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (!isValid(d)) return null;
  const days = differenceInDays(d, new Date());
  return Math.ceil(days / 30);
}

export interface ScadenzaBadgeStyle {
  bg: string;
  border: string;
  text: string;
  label: string;
  icon: string;
}

export function scadenzaBadgeStyle(dateStr: string | null | undefined): ScadenzaBadgeStyle | null {
  const lvl = scadenzaLevel(dateStr);
  if (lvl === -1) return null;
  const m = mesiAllaScadenza(dateStr);
  switch (lvl) {
    case 0: return { bg: "#7f1d1d", border: "#450a0a", text: "#ffffff", label: "Scaduto", icon: "💀" };
    case 1: return { bg: "#dc2626", border: "#991b1b", text: "#ffffff", label: `${m}m`, icon: "🚨" };
    case 2: return { bg: "#ea580c", border: "#9a3412", text: "#ffffff", label: `${m}m`, icon: "🔔" };
    case 3: return { bg: "#f59e0b", border: "#b45309", text: "#1f1300", label: `${m}m`, icon: "🔔" };
    case 4: return { bg: "#fbbf24", border: "#d97706", text: "#1f1300", label: `${m}m`, icon: "⏰" };
    case 5: return { bg: "#fde047", border: "#ca8a04", text: "#1f1300", label: `${m}m`, icon: "⏰" };
    case 6: return { bg: "#dcfce7", border: "#16a34a", text: "#14532d", label: "OK", icon: "✓" };
  }
}

/**
 * Anni di vita massimi per tipo presidio (oltre vanno smaltiti / sostituiti).
 *  - Estintori: 18 anni (DM 04/09/2017 + UNI 9994)
 *  - Manichette: 10 anni (UNI EN 671)
 *  - Naspi: 10 anni (UNI EN 671)
 */
export const ANNI_VITA: Record<string, number> = {
  EST: 18,
  MAN: 10,
  NSP: 10,
};

/** Restituisce la data di fine vita (31 dicembre dell'anno annoProduzione + ANNI_VITA[tipo]) */
export function fineVitaDate(tipo: string, annoProduzione: number | null | undefined): string | null {
  const anni = ANNI_VITA[tipo];
  if (!anni || !annoProduzione) return null;
  return `${annoProduzione + anni}-12-31`;
}

export function toISODate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function addYears(dateStr: string, years: number): string {
  const d = new Date(dateStr);
  d.setFullYear(d.getFullYear() + years);
  return toISODate(d);
}

export function addMonths(dateStr: string, months: number): string {
  const d = new Date(dateStr);
  d.setMonth(d.getMonth() + months);
  return toISODate(d);
}
