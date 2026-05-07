import { useState } from "react";
import { Printer, FileText, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TIPI_PRESIDIO, type TipoPresidio, tipoPresidioLabel } from "@/lib/api";

type Meta = { icon: string; nome: string; norma: string; bg: string; tx: string; pillBg: string };

const META: Record<TipoPresidio, Meta> = {
  EST: { icon: "🧯", nome: "Estintore",          norma: "UNI 9994-1:2024", bg: "#FDECEA", tx: "#7B1C1C", pillBg: "#C0392B" },
  REI: { icon: "🚪", nome: "Porta REI",          norma: "UNI EN 1634",     bg: "#FFF3CD", tx: "#664D00", pillBg: "#8B5E00" },
  UES: { icon: "🚨", nome: "Uscita sicurezza",   norma: "UNI EN 179/1125", bg: "#E8F5E9", tx: "#1B5E20", pillBg: "#1E7E34" },
  IDR: { icon: "🚿", nome: "Idrante",            norma: "UNI 10779",       bg: "#D5E8F4", tx: "#0C3060", pillBg: "#1A4F8A" },
  NSP: { icon: "🌀", nome: "Naspo DN25",         norma: "UNI EN 671-1",    bg: "#E1F5EE", tx: "#085041", pillBg: "#0F6E56" },
  MAN: { icon: "🔌", nome: "Manichetta",         norma: "UNI EN 14540",    bg: "#EEEDFE", tx: "#3C3489", pillBg: "#534AB7" },
  GDP: { icon: "⚙️", nome: "Gruppo press.",      norma: "UNI EN 12845",    bg: "#FDECEA", tx: "#501313", pillBg: "#791F1F" },
  SPK: { icon: "💧", nome: "Sprinkler",          norma: "UNI EN 12845",    bg: "#E1F5EE", tx: "#04342C", pillBg: "#0C444C" },
  EM:  { icon: "💡", nome: "Luce emergenza",     norma: "UNI EN 50172",    bg: "#FFF3CD", tx: "#412402", pillBg: "#633806" },
  PUL: { icon: "🔴", nome: "Pulsante allarme",   norma: "UNI EN 54-11",    bg: "#FDECEA", tx: "#501313", pillBg: "#A32D2D" },
  RIV: { icon: "💨", nome: "Rivelatore fumo",    norma: "UNI EN 54-7",     bg: "#EEEDFE", tx: "#26215C", pillBg: "#3C3489" },
  RCA: { icon: "🌡️", nome: "Rivelatore calore", norma: "UNI EN 54-5",     bg: "#EAF3DE", tx: "#173404", pillBg: "#3B6D11" },
  CEN: { icon: "🖥️", nome: "Centrale A.I.",     norma: "UNI EN 54-2",     bg: "#D5E8F4", tx: "#0C3060", pillBg: "#042C53" },
  EFC: { icon: "🌬️", nome: "Evacuatore fumo",   norma: "UNI 9494-1",      bg: "#FAECE7", tx: "#4A1B0C", pillBg: "#712B13" },
  SEG: { icon: "🔰", nome: "Segnaletica",        norma: "ISO 7010",        bg: "#EAF3DE", tx: "#173404", pillBg: "#27500A" },
  LIB: { icon: "📋", nome: "Scheda libera",      norma: "Personalizzabile",bg: "#F0F0F0", tx: "#222222", pillBg: "#444444" },
};

const CAMPI_BASE = [
  "Cliente",
  "Codice presidio",
  "Ubicazione esatta",
  "Costruttore / Marca / Modello",
  "Anno installazione",
  "Matricola / N. serie",
  "Esito controllo",
  "Note tecniche",
];

const CAMPI_TIPO: Partial<Record<TipoPresidio, string[]>> = {
  EST: ["Agente estinguente", "Peso (kg)", "Anno di revisione", "Anno di collaudo", "Fine vita (18 anni)"],
  IDR: ["Diametro DN", "Pressione (bar)", "Anno di revisione", "Anno di collaudo"],
  NSP: ["Diametro DN", "Lunghezza tubo (m)", "Anno di revisione"],
  MAN: ["Diametro DN", "Lunghezza tubo (m)", "Anno di revisione", "Anno di collaudo"],
  REI: ["Larghezza (cm)", "Altezza (cm)", "Maniglione antipanico", "Chiudiporta automatico"],
  UES: ["Maniglione antipanico", "Verifica apertura"],
  EM:  ["Tipologia (autonoma/centralizzata)", "Tempo autonomia (min)", "Test scarica"],
  PUL: ["Numero linea", "Tensione (V)"],
  RIV: ["Numero linea", "Sensibilità"],
  RCA: ["Numero linea", "Soglia (°C)"],
  CEN: ["Numero zone", "Tipo (analogica/convenzionale)"],
  GDP: ["Tipo (jockey/elettrica/diesel)", "Portata (l/min)"],
  SPK: ["Numero erogatori", "Pressione (bar)"],
  EFC: ["Superficie (m²)", "Tipo apertura"],
  SEG: ["Numero cartelli", "Verifica luminescenza"],
  LIB: ["Norma di riferimento", "Cadenza manutenzione"],
};

function stampaSchedaBianca(t: TipoPresidio) {
  const m = META[t];
  const campi = [...CAMPI_BASE.slice(0, 6), ...(CAMPI_TIPO[t] || []), ...CAMPI_BASE.slice(6)];
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  const dataOggi = new Date().toLocaleDateString("it-IT");
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Scheda bianca ${m.nome}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #000; font-size: 11pt; margin: 0; }
  .h1 { background: ${m.pillBg}; color: #fff; padding: 12px 16px; font-weight: 800; font-size: 16pt; display: flex; align-items: center; gap: 10px; }
  .h1-norma { font-size: 9pt; font-weight: normal; opacity: .85; margin-left: auto; }
  .ditta { border-bottom: 2px solid #1A4F8A; padding: 8px 16px; font-size: 9pt; color: #1A4F8A; font-weight: 700; }
  .body { padding: 14px 16px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  td { border: 1px solid #555; padding: 9px 8px; font-size: 11pt; vertical-align: top; }
  td.lbl { background: #f0f0f0; font-weight: 700; width: 35%; color: #333; font-size: 10pt; }
  td.val { min-height: 26px; }
  .footer { margin-top: 18px; display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 10pt; }
  .firma { border: 1px solid #555; padding: 10px; min-height: 90px; }
  .firma-l { font-weight: 700; color: #1A4F8A; font-size: 10pt; margin-bottom: 6px; }
  .firma-line { border-top: 1px solid #555; margin-top: 60px; padding-top: 4px; font-size: 9pt; color: #555; text-align: center; }
  .nota { background: #FFF3CD; border-left: 4px solid #ffc107; padding: 8px 12px; margin-top: 14px; font-size: 9.5pt; color: #664D00; }
  @media print { .no-print { display: none !important; } }
</style></head><body>
  <div class="h1">
    <span style="font-size:24pt">${m.icon}</span>
    <span>SCHEDA BIANCA — ${m.nome.toUpperCase()}</span>
    <span class="h1-norma">Norma: ${m.norma}</span>
  </div>
  <div class="ditta">3E di Brattoli Pasquale — Via Spagna 18/20 Z.A. — 70032 BITONTO (BA) — Tel. 080/2141277</div>
  <div class="body">
    <div style="font-size:9.5pt;color:#666;margin-bottom:8px">Documento per acquisizione dati sul campo · Data sopralluogo: ${dataOggi}</div>
    <table>
      ${campi.map((c) => `<tr><td class="lbl">${c}</td><td class="val">&nbsp;</td></tr>`).join("")}
    </table>
    <div class="nota">📌 Compilare a mano in cantiere. Rientrato in ufficio inserire i dati nel sistema (manualmente o con Import Excel).</div>
    <div class="footer">
      <div class="firma">
        <div class="firma-l">FIRMA TECNICO RILEVATORE</div>
        <div class="firma-line">Tecnico esecutore</div>
      </div>
      <div class="firma">
        <div class="firma-l">FIRMA COMMITTENTE / DELEGATO</div>
        <div class="firma-line">Per accettazione dati rilevati</div>
      </div>
    </div>
  </div>
  <div class="no-print" style="position:fixed;bottom:14px;right:14px"><button onclick="window.print()" style="padding:10px 18px;background:#1A4F8A;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer">🖨 Stampa</button></div>
</body></html>`);
  w.document.close();
  setTimeout(() => { try { w.focus(); } catch {} }, 100);
}

export default function SchedeBianchePage() {
  const [hover, setHover] = useState<TipoPresidio | null>(null);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <FileText className="w-5 h-5 text-primary" /> Schede bianche
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Moduli da stampare e portare sul campo durante il sopralluogo iniziale di un nuovo cliente
        </p>
      </div>

      <div className="rounded-lg border bg-amber-50 border-amber-200 p-3 mb-6 flex gap-3 items-start">
        <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-sm text-amber-900">
          <b>Acquisizione dati nuovo cliente.</b> Stampa la scheda del tipo presidio, compila a mano in
          cantiere, rientrato in ufficio inserisci i dati manualmente o tramite Import Excel.
        </div>
      </div>

      <Card className="p-5">
        <h2 className="font-semibold text-sm mb-3">Scarica scheda per tipo di presidio</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {TIPI_PRESIDIO.map((t) => {
            const m = META[t];
            const isHover = hover === t;
            return (
              <button
                key={t}
                data-testid={`button-scheda-bianca-${t}`}
                onMouseEnter={() => setHover(t)}
                onMouseLeave={() => setHover(null)}
                onClick={() => stampaSchedaBianca(t)}
                className="rounded-lg border-2 border-transparent p-3 text-center transition-all hover:-translate-y-0.5 hover:shadow-md"
                style={{ background: m.bg, borderColor: isHover ? m.pillBg : "transparent" }}
              >
                <div className="text-2xl mb-1">{m.icon}</div>
                <div className="text-xs font-bold" style={{ color: m.tx }}>{tipoPresidioLabel[t]}</div>
                <div className="text-[10px] opacity-70 mt-0.5" style={{ color: m.tx }}>{m.norma}</div>
                <div
                  className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full text-white"
                  style={{ background: m.pillBg }}
                >
                  <Printer className="w-3 h-3" /> Stampa
                </div>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
