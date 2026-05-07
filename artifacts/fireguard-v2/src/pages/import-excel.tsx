import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  FileSpreadsheet, Upload, CheckCircle2, AlertCircle, X, FileText,
  ChevronRight, RefreshCw, Loader2,
} from "lucide-react";
import {
  api,
  type Cliente,
  type ImportBulkBody,
  type PresidioImport,
  type DettagliReiImport,
  type DettagliUesImport,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

// ── 16 tipi presidio (clone dal monolite) ─────────────────────────────────
const TIPI_PRESIDIO = [
  { id: "EST", n: "Estintore",         ic: "🧯", c: "#C0392B", bg: "#FDECEA", tc: "#7B1C1C", nr: "UNI 9994-1:2024" },
  { id: "REI", n: "Porta REI",         ic: "🚪", c: "#8B5E00", bg: "#FFF3CD", tc: "#664D00", nr: "UNI EN 1634" },
  { id: "UES", n: "Uscita Sicurezza",  ic: "🚨", c: "#006400", bg: "#E8F5E9", tc: "#1B5E20", nr: "UNI EN 179/1125" },
  { id: "IDR", n: "Idrante",           ic: "🚿", c: "#1A4F8A", bg: "#D5E8F4", tc: "#0C3060", nr: "UNI 10779" },
  { id: "NSP", n: "Naspo DN25",        ic: "🌀", c: "#0F6E56", bg: "#E1F5EE", tc: "#085041", nr: "UNI EN 671-1" },
  { id: "MAN", n: "Manichetta",        ic: "🔌", c: "#534AB7", bg: "#EEEDFE", tc: "#3C3489", nr: "UNI EN 14540" },
  { id: "GDP", n: "Gruppo press.",     ic: "⚙️", c: "#791F1F", bg: "#FDECEA", tc: "#501313", nr: "UNI EN 12845" },
  { id: "SPK", n: "Sprinkler",         ic: "💧", c: "#0C444C", bg: "#E1F5EE", tc: "#04342C", nr: "UNI EN 12845" },
  { id: "EM",  n: "Luce emerg.",       ic: "💡", c: "#633806", bg: "#FFF3CD", tc: "#412402", nr: "UNI EN 50172" },
  { id: "PUL", n: "Pulsante em.",      ic: "🔴", c: "#A32D2D", bg: "#FDECEA", tc: "#501313", nr: "UNI EN 54-11" },
  { id: "RIV", n: "Riv. fumo",         ic: "💨", c: "#3C3489", bg: "#EEEDFE", tc: "#26215C", nr: "UNI EN 54-7" },
  { id: "RCA", n: "Riv. calore",       ic: "🌡️", c: "#3B6D11", bg: "#EAF3DE", tc: "#173404", nr: "UNI EN 54-5" },
  { id: "CEN", n: "Centrale AI",       ic: "🖥️", c: "#042C53", bg: "#D5E8F4", tc: "#0C3060", nr: "UNI EN 54-2" },
  { id: "EFC", n: "Evacuatore",        ic: "🌬️", c: "#712B13", bg: "#FAECE7", tc: "#4A1B0C", nr: "UNI 9494-1" },
  { id: "SEG", n: "Segnaletica",       ic: "🔰", c: "#27500A", bg: "#EAF3DE", tc: "#173404", nr: "ISO 7010" },
  { id: "LIB", n: "Libero",            ic: "📋", c: "#444",    bg: "#F0F0F0", tc: "#222",    nr: "Personalizzabile" },
] as const;

interface XlHeader { label: string; idx: number }

interface ParsedFile {
  nomeFile: string;
  righe: unknown[][];
  headers: XlHeader[];
  clienteRilevato: string;
}

// ────────── Helpers fuzzy (porting da monolite) ─────────────────────────────
function colIdx(headers: XlHeader[], keyword: string): number {
  const kw = keyword.toLowerCase().trim();
  let h = headers.find(h => h.label.toLowerCase().trim() === kw);
  if (h) return h.idx;
  h = headers.find(h => h.label.toLowerCase().includes(kw));
  return h ? h.idx : -1;
}

function colVal(row: unknown[], headers: XlHeader[], keyword: string): string {
  const i = colIdx(headers, keyword);
  return i >= 0 ? String(row[i] ?? "").trim() : "";
}

function colValKg(row: unknown[], headers: XlHeader[]): string {
  const candidates = headers.filter(h => {
    const l = h.label.toLowerCase().trim();
    return l === "kg" || l === "carica" || l === "carica nominale" || l === "kg carica";
  });
  if (candidates.length > 0) return String(row[candidates[0].idx] ?? "").trim();
  const h = headers.find(h => {
    const l = h.label.toLowerCase();
    return l.includes("kg") && !l.includes("total") && !l.includes("kg/t") && l !== "kgt";
  });
  return h ? String(row[h.idx] ?? "").trim() : "";
}

function colValKgTot(row: unknown[], headers: XlHeader[]): string {
  const candidates = headers.filter(h => {
    const l = h.label.toLowerCase().trim();
    return l.includes("totale") || l.includes("kg tot") || l.includes("peso tot") ||
           l.includes("peso comp") || l === "kg totale" ||
           l === "kg/t." || l === "kg/t" || l === "kg tot." ||
           l.includes("kg/t") || l === "kgt" || l === "kg tot";
  });
  if (candidates.length > 0) return String(row[candidates[0].idx] ?? "").trim();
  const kgCols = headers.filter(h => h.label.toLowerCase().includes("kg"));
  if (kgCols.length >= 2) return String(row[kgCols[1].idx] ?? "").trim();
  return "";
}

/** Cerca l'agente estinguente: prima per header, poi tenta di dedurlo dal contenuto delle celle */
function trovaAgente(row: unknown[], headers: XlHeader[]): string {
  // 1. Header espliciti (più varianti possibili)
  const direct = colVal(row, headers, "agente")
              || colVal(row, headers, "estingu")
              || colVal(row, headers, "tipo agente")
              || colVal(row, headers, "tipo est")
              || colVal(row, headers, "carica");
  if (direct) {
    const norm = normalizzaAgente(direct);
    if (norm) return norm;
  }
  // 2. Fallback: scansiona tutte le celle alla ricerca di parole chiave note
  for (const cell of row) {
    const norm = normalizzaAgente(String(cell ?? ""));
    if (norm) return norm;
  }
  return "";
}

/** Normalizza la stringa cella in un agente standard se ne contiene il nome */
function normalizzaAgente(s: string): string {
  const t = s.toLowerCase();
  if (!t) return "";
  if (/\bpolvere\b|\bpolv\b/.test(t)) return "Polvere";
  if (/\bco2\b|co\s*₂|anidride/.test(t)) return "CO2";
  if (/\bschiuma\b|schiumog/.test(t)) return "Schiuma";
  if (/\bacqua\b|idric/.test(t)) return "Acqua";
  if (/\bidro\s*nebulizz/.test(t)) return "Acqua nebulizzata";
  // Se è già una stringa breve "pulita" tipo "POLVERE 6KG", "CO2 5KG"
  if (t.length < 30 && /[a-z]{3,}/.test(t) && !/\d{4}/.test(t)) {
    // Solo se sembra un agente (no anni, no marche lunghe)
    const upperWord = s.trim().split(/\s+/)[0];
    if (upperWord && upperWord.length >= 3 && upperWord.length < 20) {
      const u = upperWord.toLowerCase();
      if (["polvere","co2","schiuma","acqua","halon","idrico"].some(k => u.includes(k))) {
        return upperWord.charAt(0).toUpperCase() + upperWord.slice(1).toLowerCase();
      }
    }
  }
  return "";
}

function parseAnno(s: string): number | null {
  if (!s) return null;
  const m = s.match(/(\d{4})/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return n >= 1900 && n <= 2200 ? n : null;
}

// ────────── Costruzione presidi per modalità ───────────────────────────────
function buildPresidio(
  tipo: string,
  row: unknown[],
  headers: XlHeader[],
): PresidioImport | null {
  if (tipo === "REI") {
    const primaCol = String(row[0] ?? "").trim();
    if (!primaCol || isNaN(parseInt(primaCol, 10))) return null;
    const tuttoTesto = row.slice(0, 6).map(c => String(c ?? "")).join(" ");
    if (tuttoTesto.length > 200) return null;
    const matricolaCol = String(row[15] ?? row[16] ?? "").trim();
    if (matricolaCol.length > 20) return null;

    const numPorta = primaCol;
    const tipoREI = String(row[1] ?? "").trim();
    const costrREI = String(row[8] ?? "").trim();
    const annoREI = String(row[9] ?? "").trim();
    const matrREI = String(row[15] ?? "").trim() || numPorta;
    const anteREI = String(row[2] ?? "").trim();
    const esitoCrudo = colVal(row, headers, "esito") || colVal(row, headers, "esit") || "";
    const esitoNorm = esitoCrudo.toLowerCase().includes("non") ? "nc"
                    : (esitoCrudo.toLowerCase().startsWith("c") && esitoCrudo.length < 10) ? "ok"
                    : "N.V.";

    const dettagli: DettagliReiImport = {
      tipoRei:                    tipoREI,
      ante:                       anteREI,
      viteria:                    String(row[3]  ?? "").trim(),
      cerniere:                   String(row[4]  ?? "").trim(),
      ossidazione:                String(row[5]  ?? "").trim(),
      verniciatura:               String(row[6]  ?? "").trim(),
      marcaCe:                    String(row[7]  ?? "").trim(),
      guarnizioniTermoespandenti: String(row[10] ?? "").trim(),
      guarnizioniBattuta:         String(row[11] ?? "").trim(),
      chiudiporta:                String(row[12] ?? "").trim(),
      coordinatoreChiusura:       String(row[13] ?? "").trim(),
      giocoPortaTelaio:           String(row[14] ?? "").trim(),
      integritaMeccanica:         String(row[16] ?? "").trim(),
      dinamometroLibera:          String(row[17] ?? "").trim(),
      dinamometroPressione:       String(row[18] ?? "").trim(),
      rientroScrocchi:            String(row[19] ?? "").trim(),
      barraLunghezza:             String(row[20] ?? "").trim(),
      barraAltezza:               String(row[21] ?? "").trim(),
      manutenzioneEseguita:       String(row[22] ?? "").trim(),
    };

    return {
      ubicazione:    numPorta ? `Porta n. ${numPorta}` : "",
      matricola:     matrREI,
      costruttore:   costrREI,
      annoProduzione: parseAnno(annoREI),
      esito:         esitoNorm,
      dettagliRei:   dettagli,
    };
  }

  if (tipo === "UES") {
    const primaColUES = String(row[0] ?? "").trim();
    if (!primaColUES || isNaN(parseInt(primaColUES, 10))) return null;

    const numUES = primaColUES;
    const esitoCrudo = String(row[23] ?? row[22] ?? row[21] ?? "").trim();
    const esitoNorm = esitoCrudo.toLowerCase().includes("n.c") ? "nc"
                    : (esitoCrudo.toLowerCase().startsWith("c") && esitoCrudo.length < 5) ? "ok"
                    : "N.V.";
    const tipoAnte = String(row[2] ?? "").trim();
    const numAnte = tipoAnte.replace(/[^0-9]/g, "").trim() || "1";
    const lettera = tipoAnte.replace(/[^AEae]/g, "").toUpperCase();
    const tipoDisp = lettera.includes("A") ? "Antipanico" : lettera.includes("E") ? "Emergenza" : "";
    const ubicazione = String(row[22] ?? "").trim();

    const dettagli: DettagliUesImport = {
      dispositivo:          String(row[1] ?? "").trim(),
      tipoUes:              tipoDisp,
      ante:                 numAnte,
      viteria:              String(row[3]  ?? "").trim(),
      cerniere:             String(row[4]  ?? "").trim(),
      ossidazione:          String(row[5]  ?? "").trim(),
      verniciatura:         String(row[6]  ?? "").trim(),
      marcaCe:              String(row[7]  ?? "").trim(),
      integritaMeccanica:   String(row[10] ?? "").trim(),
      dinamometroLibera:    String(row[11] ?? "").trim(),
      dinamometroPressione: String(row[12] ?? "").trim(),
      rientroScrocchi:      String(row[13] ?? "").trim(),
      barraLunghezza:       String(row[14] ?? "").trim(),
      barraAltezza:         String(row[15] ?? "").trim(),
      manutenzioneEseguita: String(row[16] ?? "").trim(),
    };

    return {
      ubicazione:    ubicazione || (numUES ? `Uscita n. ${numUES}` : ""),
      matricola:     numUES,
      annoProduzione: parseAnno(String(row[9] ?? "")),
      costruttore:   String(row[8] ?? "").trim(),
      esito:         esitoNorm,
      dettagliUes:   dettagli,
    };
  }

  // ── Default: EST e tutti gli altri presidi standard ─────────────────────
  const vals = row.filter(c => String(c ?? "").trim().length > 0);
  if (vals.length < 3) return null;

  const annop = colVal(row, headers, "anno") || colVal(row, headers, "prod");
  const vitaExcel = colVal(row, headers, "vita");
  let annoVitaFine: number | null = parseAnno(vitaExcel);
  if (annoVitaFine === null) {
    const annoNum = parseInt(annop, 10);
    if (!isNaN(annoNum) && annoNum >= 1980) annoVitaFine = annoNum + 18;
  }

  return {
    ubicazione:        colVal(row, headers, "posiz") || colVal(row, headers, "ubicaz") || colVal(row, headers, "ubicazione"),
    matricola:         colVal(row, headers, "matricol"),
    costruttore:       colVal(row, headers, "costrut") || colVal(row, headers, "marca") || colVal(row, headers, "produt"),
    annoProduzione:    parseAnno(annop),
    annoVitaFine:      annoVitaFine,
    annoRevisione:     parseAnno(colVal(row, headers, "revis")),
    annoCollaudo:      parseAnno(colVal(row, headers, "collaud")),
    esito:             colVal(row, headers, "esit") || "N.V.",
    agenteEstinguente: trovaAgente(row, headers),
    pesoKg:            colValKg(row, headers),
    pesoTotaleKg:      colValKgTot(row, headers),
    note:              colVal(row, headers, "note"),
  };
}

// ────────────────── COMPONENTE PRINCIPALE ────────────────────────────────
export default function ImportExcelPage() {
  const { toast } = useToast();
  const [tipoSelezionato, setTipoSelezionato] = useState<string>("");
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [clienteIdScelto, setClienteIdScelto] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const [importing, setImporting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.clienti.list().then(setClienti).catch(() => {});
  }, []);

  // Match esatto del cliente rilevato in anagrafica
  const matchEsatto = useMemo(() => {
    if (!parsed?.clienteRilevato) return null;
    const target = parsed.clienteRilevato.toLowerCase().trim();
    return clienti.find(c => c.ragioneSociale.toLowerCase().trim() === target) ?? null;
  }, [parsed, clienti]);

  // Quando cambia il file, imposta cliente scelto al match esatto se disponibile
  useEffect(() => {
    if (matchEsatto) setClienteIdScelto(matchEsatto.id);
    else setClienteIdScelto(""); // "" = crea nuovo
  }, [matchEsatto]);

  // ── Parsing file Excel ────────────────────────────────────────────────
  function elaboraFile(file: File) {
    if (!tipoSelezionato) {
      toast({ title: "Seleziona prima il tipo di presidio", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target!.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array", cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: false });

        // Trova riga header (prima con >=3 celle non vuote)
        let hdrIdx = 0;
        for (let i = 0; i < Math.min(15, rows.length); i++) {
          const c = rows[i].filter(x => String(x ?? "").trim()).length;
          if (c >= 3) { hdrIdx = i; break; }
        }

        const headers: XlHeader[] = rows[hdrIdx].map((h, i) => ({
          label: String(h ?? `Col ${i + 1}`).trim(),
          idx:   i,
        }));
        const dataRows = rows.slice(hdrIdx + 1).filter(r => r.some(c => String(c ?? "").trim()));

        // Cliente rilevato: righe sopra l'header concatenate
        let clienteRilevato = "";
        for (let i = 0; i < hdrIdx; i++) {
          const txt = rows[i].filter(c => String(c ?? "").trim()).join(" ").trim();
          if (txt.length > 3) { clienteRilevato = txt.substring(0, 80); break; }
        }

        setParsed({ nomeFile: file.name, righe: dataRows, headers, clienteRilevato });
        toast({ title: `File letto: ${dataRows.length} righe trovate` });
      } catch (err) {
        toast({ title: `Errore lettura: ${(err as Error).message}`, variant: "destructive" });
      }
    };
    reader.onerror = () => toast({ title: "Impossibile leggere il file", variant: "destructive" });
    reader.readAsArrayBuffer(file);
  }

  // ── Mapping colonne (anteprima) ─────────────────────────────────────────
  const campiNoti = ["posiz", "tipo", "kg", "costrut", "anno", "matricol", "attivi", "verific", "scad", "revis", "collaud", "vita", "esit"];

  // ── Esecuzione import ───────────────────────────────────────────────────
  async function handleImport() {
    if (!parsed || !tipoSelezionato) return;

    // Costruisci elenco presidi processati
    const presidi: PresidioImport[] = [];
    for (const row of parsed.righe) {
      const p = buildPresidio(tipoSelezionato, row, parsed.headers);
      if (p) presidi.push(p);
    }

    if (presidi.length === 0) {
      toast({ title: "Nessun presidio valido nel file (controlla il formato)", variant: "destructive" });
      return;
    }

    const tipoNome = TIPI_PRESIDIO.find(t => t.id === tipoSelezionato)?.n ?? tipoSelezionato;
    const cliInfo = clienteIdScelto
      ? clienti.find(c => c.id === clienteIdScelto)?.ragioneSociale ?? clienteIdScelto
      : (parsed.clienteRilevato || parsed.nomeFile.replace(/\.[^.]+$/, "")) + " (NUOVO cliente)";

    const conferma = confirm(
      `📋 Stai per importare:\n\n` +
      `• Tipo: ${tipoNome}\n` +
      `• Cliente: ${cliInfo}\n` +
      `• Presidi da aggiungere: ${presidi.length}\n\n` +
      `Confermi l'importazione?`,
    );
    if (!conferma) return;

    setImporting(true);
    try {
      const body: ImportBulkBody = {
        tipo:    tipoSelezionato,
        presidi: presidi,
      };
      if (clienteIdScelto) {
        body.clienteId = clienteIdScelto;
      } else {
        const nomeCliente = (parsed.clienteRilevato || parsed.nomeFile.replace(/\.[^.]+$/, "") || "Cliente importato")
          .substring(0, 60).trim();
        body.nuovoCliente = { ragioneSociale: nomeCliente };
      }

      const res = await api.import.bulk(body);
      const dupMsg = res.duplicatiSaltati > 0 ? ` (${res.duplicatiSaltati} duplicati ignorati)` : "";
      toast({
        title: res.clienteCreato
          ? `✅ Nuovo cliente: ${res.ragioneSociale} — ${res.inseriti} presidi importati${dupMsg}`
          : `✅ ${res.inseriti} presidi aggiunti a ${res.ragioneSociale}${dupMsg}`,
      });

      // Reset e ricarica anagrafica clienti
      setParsed(null);
      setTipoSelezionato("");
      setClienteIdScelto("");
      if (inputRef.current) inputRef.current.value = "";
      api.clienti.list().then(setClienti).catch(() => {});
    } catch (err) {
      toast({ title: `Errore import: ${(err as Error).message}`, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  }

  function handleReset() {
    setParsed(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="p-4 lg:p-6 max-w-6xl mx-auto space-y-6" data-testid="page-import-excel">
      <div className="flex items-center gap-3">
        <FileSpreadsheet className="w-7 h-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold leading-none">Import Excel</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Importa presidi da un file Excel/CSV: il sistema rileva automaticamente le colonne più comuni.
          </p>
        </div>
      </div>

      {/* ───────────────────── STEP 1: tipo presidio ───────────────────── */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold">1</span>
          <h2 className="font-semibold">Scegli il tipo di presidio da importare</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {TIPI_PRESIDIO.map(t => {
            const sel = t.id === tipoSelezionato;
            return (
              <button
                key={t.id}
                onClick={() => setTipoSelezionato(t.id)}
                data-testid={`tipo-${t.id}`}
                className="rounded-lg p-2 text-center transition-all hover:-translate-y-0.5 hover:shadow-md border-2"
                style={{
                  background: t.bg,
                  borderColor: sel ? t.c : "transparent",
                  boxShadow:   sel ? `0 0 0 3px ${t.c}33` : "none",
                }}
              >
                <div className="text-2xl leading-none">{t.ic}</div>
                <div className="text-[11px] font-bold mt-1" style={{ color: t.tc }}>{t.n}</div>
                <div className="text-[9px] opacity-70" style={{ color: t.tc }}>{t.nr}</div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* ───────────────────── STEP 2: drop zone ───────────────────── */}
      <Card className={`p-5 ${!tipoSelezionato ? "opacity-50 pointer-events-none" : ""}`}>
        <div className="flex items-center gap-2 mb-4">
          <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold">2</span>
          <h2 className="font-semibold">Carica il file Excel/CSV</h2>
          {tipoSelezionato && (
            <span className="ml-auto text-xs text-muted-foreground">
              Modalità: <strong>{TIPI_PRESIDIO.find(t => t.id === tipoSelezionato)?.n}</strong>
            </span>
          )}
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files[0];
            if (f) elaboraFile(f);
          }}
          onClick={() => inputRef.current?.click()}
          data-testid="drop-zone"
          className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all ${
            dragOver ? "border-primary bg-primary/5" : "border-border bg-muted/30 hover:border-primary/50"
          }`}
        >
          <Upload className="w-12 h-12 mx-auto mb-3 text-primary" />
          <p className="font-semibold mb-1">Trascina qui il file Excel o CSV</p>
          <p className="text-sm text-muted-foreground">oppure <span className="text-primary underline">scegli un file</span></p>
          <p className="text-xs text-muted-foreground mt-3">Formati supportati: .xlsx, .xls, .csv</p>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            data-testid="input-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) elaboraFile(f);
            }}
          />
        </div>
      </Card>

      {/* ───────────────────── PREVIEW ───────────────────── */}
      {parsed && (
        <Card className="p-5 space-y-4" data-testid="preview-card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <div>
                <p className="font-semibold text-sm">{parsed.nomeFile}</p>
                <p className="text-xs text-muted-foreground">
                  {parsed.righe.length} righe — {parsed.headers.length} colonne
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={handleReset} data-testid="button-reset-import">
              <X className="w-4 h-4 mr-1" /> Annulla
            </Button>
          </div>

          {/* Cliente: selettore sempre visibile (anche se non rilevato dal file) */}
          <div
            className="rounded-lg p-3 border"
            style={{
              background: matchEsatto ? "rgb(234,243,222)" : "rgb(255,251,235)",
              borderColor: matchEsatto ? "rgb(192,221,151)" : "rgb(245,158,11)",
            }}
          >
            {matchEsatto ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-2 text-sm" style={{ color: "rgb(27,94,32)" }}>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Cliente trovato in anagrafica:</span>
                  <strong>{matchEsatto.ragioneSociale}</strong>
                </div>
                <div className="flex items-center gap-2 sm:ml-auto">
                  <Label className="text-xs whitespace-nowrap">Cambia:</Label>
                  <select
                    data-testid="select-cliente"
                    value={clienteIdScelto}
                    onChange={(e) => setClienteIdScelto(e.target.value)}
                    className="px-2 py-1.5 text-xs border rounded-md bg-white max-w-xs"
                  >
                    {clienti
                      .slice()
                      .sort((a, b) => a.ragioneSociale.localeCompare(b.ragioneSociale, "it"))
                      .map(c => (
                        <option key={c.id} value={c.id}>
                          {c.ragioneSociale} ({c.id})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-2 text-sm" style={{ color: "rgb(180,83,9)" }}>
                  <AlertCircle className="w-4 h-4" />
                  <span>{parsed.clienteRilevato ? "Cliente dal file:" : "Cliente non rilevato:"}</span>
                  <strong>{parsed.clienteRilevato || "(nessuno nel file)"}</strong>
                </div>
                <div className="flex items-center gap-2 sm:ml-auto">
                  <Label className="text-xs whitespace-nowrap">Assegna a:</Label>
                  <select
                    data-testid="select-cliente"
                    value={clienteIdScelto}
                    onChange={(e) => setClienteIdScelto(e.target.value)}
                    className="px-2 py-1.5 text-xs border-2 border-amber-400 rounded-md bg-amber-50 max-w-xs"
                  >
                    <option value="">
                      ➕ Crea nuovo: {parsed.clienteRilevato || parsed.nomeFile.replace(/\.[^.]+$/, "")}
                    </option>
                    {clienti
                      .slice()
                      .sort((a, b) => a.ragioneSociale.localeCompare(b.ragioneSociale, "it"))
                      .map(c => (
                        <option key={c.id} value={c.id}>
                          {c.ragioneSociale} ({c.id})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Mapping colonne */}
          <div>
            <p className="text-sm font-semibold mb-2">Mappatura colonne (prime 15)</p>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
              {parsed.headers.slice(0, 15).map(h => {
                const hl = h.label.toLowerCase();
                const match = campiNoti.find(c => hl.includes(c));
                return (
                  <div
                    key={h.idx}
                    className="rounded-md border p-2 text-xs"
                    style={{
                      background: match ? "rgb(234,243,222)" : "rgb(248,248,248)",
                      borderColor: match ? "rgb(192,221,151)" : "rgb(224,224,224)",
                    }}
                  >
                    <div className="font-semibold truncate" style={{ color: match ? "rgb(30,126,52)" : "#555" }}>
                      {h.label}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      {match ? "✅ Riconosciuto" : `col. ${h.idx + 1}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tabella anteprima */}
          <div>
            <p className="text-sm font-semibold mb-2">Anteprima (prime 10 righe)</p>
            <div className="overflow-x-auto max-h-[300px] overflow-y-auto border rounded-md">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    {parsed.headers.slice(0, 15).map(h => (
                      <th key={h.idx} className="text-left p-2 border-b font-semibold whitespace-nowrap">
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parsed.righe.slice(0, 10).map((row, ri) => (
                    <tr key={ri} className="border-b last:border-b-0 hover:bg-muted/50">
                      {parsed.headers.slice(0, 15).map(h => (
                        <td key={h.idx} className="p-2">
                          {String(row[h.idx] ?? "").trim()}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Azioni */}
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button
              onClick={handleImport}
              disabled={importing}
              className="flex-1"
              data-testid="button-import"
            >
              {importing ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Importazione in corso…</>
              ) : (
                <><ChevronRight className="w-4 h-4 mr-2" /> Importa {parsed.righe.length} righe</>
              )}
            </Button>
            <Button variant="outline" onClick={handleReset} disabled={importing} data-testid="button-reset-2">
              <RefreshCw className="w-4 h-4 mr-2" /> Reset
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
