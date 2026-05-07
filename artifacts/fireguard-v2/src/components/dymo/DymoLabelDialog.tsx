import { useEffect, useState, useRef, useCallback } from "react";
import { Printer, Download, X } from "lucide-react";
import { api, type Presidio, type Ditta, tipoPresidioLabel } from "@/lib/api";
import { generateQrDataUrl, getPresidioPublicUrl } from "@/lib/qrUtils";
import { formatDateIT } from "@/lib/dateUtils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

type FormatoKey = "std" | "small" | "xl";

interface FormatoDef {
  key: FormatoKey;
  label: string;
  desc: string;
  // Dimensioni fisiche reali in mm (larghezza x altezza)
  wMm: number;
  hMm: number;
  // QR e font ottimizzati per il formato
  qrMm: number;
  titoloPx: number;
  testoPx: number;
}

const FORMATI: FormatoDef[] = [
  { key: "std",   label: "Standard 89×36mm",  desc: "Dymo 99012 — la più comune",   wMm: 89,  hMm: 36,  qrMm: 30, titoloPx: 9,  testoPx: 7 },
  { key: "small", label: "Compatta 54×25mm",  desc: "Dymo 11352 — per presidi piccoli", wMm: 54,  hMm: 25,  qrMm: 22, titoloPx: 7,  testoPx: 6 },
  { key: "xl",    label: "Grande 104×159mm",  desc: "Dymo 4XL — etichetta vetrina", wMm: 104, hMm: 159, qrMm: 70, titoloPx: 16, testoPx: 12 },
];

interface Props {
  presidio: Presidio | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/** Dialog "Point and Print": anteprima 1:1 della targhetta Dymo + stampa diretta.
 *  - Genera un QR Code che punta all'URL pubblico del presidio (scansionabile da
 *    qualsiasi app fotocamera del telefono).
 *  - 3 formati Dymo selezionabili.
 *  - La stampa avviene in un iframe nascosto con `@page { size: WxH }` per non
 *    sporcare il layout dell'app e per imporre al browser le dimensioni esatte. */
export function DymoLabelDialog({ presidio, open, onOpenChange }: Props) {
  const { toast } = useToast();
  const [formato, setFormato] = useState<FormatoKey>("std");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [ditta, setDitta] = useState<Ditta | null>(null);
  // Tracciamento di TUTTI gli iframe di stampa attivi (non solo l'ultimo)
  // così che cliccando "Stampa" più volte non si accumulino nodi nel DOM.
  const printIframesRef = useRef<Set<HTMLIFrameElement>>(new Set());

  // Carica info ditta una sola volta (cache locale)
  useEffect(() => {
    if (open && !ditta) {
      api.ditta.get().then(setDitta).catch(() => setDitta(null));
    }
  }, [open, ditta]);

  // Rigenera QR ogni volta che cambia il presidio o il formato (più px = più nitido).
  // Flag `cancelled` per evitare race se l'utente cambia formato rapidamente:
  // solo l'ultima promise può aggiornare lo state.
  useEffect(() => {
    if (!presidio || !open) { setQrDataUrl(""); return; }
    const def = FORMATI.find(f => f.key === formato)!;
    let cancelled = false;
    generateQrDataUrl(getPresidioPublicUrl(presidio.id), { width: def.qrMm * 10 })
      .then(url => { if (!cancelled) setQrDataUrl(url); })
      .catch(() => { if (!cancelled) setQrDataUrl(""); });
    return () => { cancelled = true; };
  }, [presidio, formato, open]);

  // All'unmount del componente rimuovi qualsiasi iframe di stampa rimasto
  // attaccato al body (es. se l'utente naviga via prima della cleanup naturale).
  useEffect(() => {
    const iframes = printIframesRef.current;
    return () => {
      iframes.forEach(f => { try { document.body.removeChild(f); } catch { /* noop */ } });
      iframes.clear();
    };
  }, []);

  const removeIframe = useCallback((iframe: HTMLIFrameElement) => {
    if (!printIframesRef.current.has(iframe)) return;
    try { document.body.removeChild(iframe); } catch { /* noop */ }
    printIframesRef.current.delete(iframe);
  }, []);

  if (!presidio) return null;
  const def = FORMATI.find(f => f.key === formato)!;

  function buildPrintHtml(): string {
    const intestazione = ditta?.ragioneSociale || "3E — Pasquale Brattoli";
    const tipoLabel = tipoPresidioLabel[presidio!.tipo] || presidio!.tipo;
    const ubicazione = presidio!.ubicazione || "";
    const scadenza = presidio!.prossimaScadenza ? `Scad. ${formatDateIT(presidio!.prossimaScadenza)}` : "";
    const qrSize = def.qrMm;
    const isXL = def.key === "xl";

    // Per il formato XL grande il layout è verticale (QR sopra, testo sotto).
    // Per gli altri formati orizzontale (QR a sinistra, testo a destra).
    const layout = isXL ? "column" : "row";

    return `<!doctype html>
<html><head>
<meta charset="utf-8" />
<title>Targhetta ${presidio!.codice}</title>
<style>
  @page { size: ${def.wMm}mm ${def.hMm}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .label {
    width: ${def.wMm}mm; height: ${def.hMm}mm;
    padding: 2mm; display: flex; flex-direction: ${layout};
    gap: 2mm; align-items: ${isXL ? "center" : "stretch"};
    overflow: hidden; page-break-after: always;
  }
  .qr { width: ${qrSize}mm; height: ${qrSize}mm; flex-shrink: 0; }
  .qr img { width: 100%; height: 100%; display: block; }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: ${isXL ? "flex-start" : "space-between"}; gap: 0.5mm; ${isXL ? "text-align: center;" : ""} }
  .marchio { font-size: ${Math.max(5, def.testoPx - 1)}pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.3px; line-height: 1.1; border-bottom: 0.3mm solid #000; padding-bottom: 0.5mm; }
  .titolo { font-size: ${def.titoloPx}pt; font-weight: 700; line-height: 1.1; word-break: break-word; }
  .codice { font-family: 'Courier New', monospace; font-size: ${def.testoPx + 1}pt; font-weight: 700; }
  .meta { font-size: ${def.testoPx}pt; line-height: 1.2; word-break: break-word; }
  .meta .label-key { color: #555; }
  .scad { font-size: ${def.testoPx}pt; font-weight: 700; }
</style>
</head><body>
  <div class="label">
    <div class="qr"><img src="${qrDataUrl}" alt="QR" /></div>
    <div class="info">
      <div class="marchio">${escapeHtml(intestazione)}</div>
      <div class="titolo">${escapeHtml(tipoLabel)}</div>
      <div class="codice">${escapeHtml(presidio!.codice)}</div>
      ${ubicazione ? `<div class="meta"><span class="label-key">Ubic.:</span> ${escapeHtml(ubicazione)}</div>` : ""}
      ${scadenza ? `<div class="scad">${escapeHtml(scadenza)}</div>` : ""}
    </div>
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.focus(); window.print(); }, 80);
    });
  </script>
</body></html>`;
  }

  function handlePrint() {
    if (!qrDataUrl) {
      toast({ title: "QR ancora in generazione, riprova tra un attimo", variant: "destructive" });
      return;
    }
    // Pulisci subito tutti gli iframe precedenti: se l'utente clicca "Stampa"
    // più volte, non vogliamo accumulare nodi nel DOM (memory leak).
    Array.from(printIframesRef.current).forEach(removeIframe);

    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;left:-10000px;top:0;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    printIframesRef.current.add(iframe);

    const doc = iframe.contentDocument;
    if (!doc) {
      removeIframe(iframe);
      toast({ title: "Impossibile aprire il dialogo di stampa", variant: "destructive" });
      return;
    }
    doc.open();
    doc.write(buildPrintHtml());
    doc.close();

    // Cleanup primario: l'evento `afterprint` viene emesso dal browser quando
    // l'utente conferma o annulla il dialogo di stampa (supporto: tutti i
    // browser moderni, IE10+). Rimuoviamo l'iframe immediatamente.
    const cw = iframe.contentWindow;
    if (cw) {
      cw.addEventListener("afterprint", () => removeIframe(iframe), { once: true });
    }
    // Fallback di sicurezza (60s): per ambienti dove `afterprint` non viene
    // emesso (alcuni driver di stampa lenti, situazioni anomale).
    setTimeout(() => removeIframe(iframe), 60_000);
  }

  function handleDownloadPng() {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `QR-${presidio!.codice}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // Scala anteprima: per i formati piccoli mostriamo a 3x mm così l'utente
  // vede chiaramente cosa stamperà. Per il formato XL riduciamo per stare in dialog.
  const previewScale = def.key === "xl" ? 1.4 : 3;
  const previewW = def.wMm * previewScale;
  const previewH = def.hMm * previewScale;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="w-4 h-4" />
            Stampa Targhetta Dymo — {presidio.codice}
          </DialogTitle>
          <DialogDescription>
            Anteprima della targhetta adesiva con QR Code dinamico. Scegli il formato e premi Stampa.
          </DialogDescription>
        </DialogHeader>

        {/* Selettore formato */}
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Formato etichetta</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {FORMATI.map(f => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFormato(f.key)}
                data-testid={`formato-${f.key}`}
                className={`text-left rounded-md border px-3 py-2 transition-colors hover-elevate ${
                  formato === f.key ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border"
                }`}
              >
                <div className="text-sm font-semibold">{f.label}</div>
                <div className="text-xs text-muted-foreground">{f.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Anteprima */}
        <div className="rounded-lg border-2 border-dashed bg-secondary/40 p-4 flex items-center justify-center min-h-[180px] overflow-auto">
          {qrDataUrl ? (
            <div
              data-testid="dymo-preview"
              style={{
                width: `${previewW}mm`,
                height: `${previewH}mm`,
                background: "#fff",
                color: "#000",
                fontFamily: "Arial, Helvetica, sans-serif",
                display: "flex",
                flexDirection: def.key === "xl" ? "column" : "row",
                alignItems: def.key === "xl" ? "center" : "stretch",
                gap: `${2 * previewScale}mm`,
                padding: `${2 * previewScale}mm`,
                boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                overflow: "hidden",
              }}
            >
              <img
                src={qrDataUrl}
                alt="QR"
                style={{ width: `${def.qrMm * previewScale}mm`, height: `${def.qrMm * previewScale}mm`, flexShrink: 0, display: "block" }}
              />
              <div style={{
                flex: 1, minWidth: 0,
                display: "flex", flexDirection: "column",
                justifyContent: def.key === "xl" ? "flex-start" : "space-between",
                textAlign: def.key === "xl" ? "center" : "left",
                gap: `${0.5 * previewScale}mm`,
              }}>
                <div style={{ fontSize: `${(def.testoPx - 1) * previewScale * 0.5}mm`, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.3px", borderBottom: "0.3mm solid #000", paddingBottom: `${0.5 * previewScale}mm`, lineHeight: 1.1 }}>
                  {ditta?.ragioneSociale || "3E — Pasquale Brattoli"}
                </div>
                <div style={{ fontSize: `${def.titoloPx * previewScale * 0.5}mm`, fontWeight: 700, lineHeight: 1.1, wordBreak: "break-word" }}>
                  {tipoPresidioLabel[presidio.tipo] || presidio.tipo}
                </div>
                <div style={{ fontFamily: "'Courier New', monospace", fontSize: `${(def.testoPx + 1) * previewScale * 0.5}mm`, fontWeight: 700 }}>
                  {presidio.codice}
                </div>
                {presidio.ubicazione && (
                  <div style={{ fontSize: `${def.testoPx * previewScale * 0.5}mm`, lineHeight: 1.2, wordBreak: "break-word" }}>
                    <span style={{ color: "#555" }}>Ubic.:</span> {presidio.ubicazione}
                  </div>
                )}
                {presidio.prossimaScadenza && (
                  <div style={{ fontSize: `${def.testoPx * previewScale * 0.5}mm`, fontWeight: 700 }}>
                    Scad. {formatDateIT(presidio.prossimaScadenza)}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-12">Generazione QR…</div>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground text-center">
          Il QR Code punta a <code className="font-mono">{getPresidioPublicUrl(presidio.id)}</code><br />
          Scansionando dal telefono si apre la pagina del presidio.
        </p>

        <div className="flex gap-2 justify-end pt-2">
          <Button variant="outline" size="sm" onClick={handleDownloadPng} disabled={!qrDataUrl} data-testid="button-download-qr-only">
            <Download className="w-3.5 h-3.5 mr-1.5" />Scarica QR (PNG)
          </Button>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            <X className="w-3.5 h-3.5 mr-1.5" />Chiudi
          </Button>
          <Button size="sm" onClick={handlePrint} disabled={!qrDataUrl} data-testid="button-print-dymo">
            <Printer className="w-3.5 h-3.5 mr-1.5" />Stampa Targhetta
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
