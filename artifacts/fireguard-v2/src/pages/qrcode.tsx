import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { QrCode, Download, User, Shield, Info } from "lucide-react";
import { api, type Cliente, type Presidio, type InterventoConScheda, tipoPresidioLabel } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateIT } from "@/lib/dateUtils";

const APP_BASE = (() => {
  if (typeof window === "undefined") return "";
  return `${window.location.protocol}//${window.location.host}`;
})();

async function toDataURL(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 320,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
}

function downloadPNG(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export default function QRCodePage() {
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [interventi, setInterventi] = useState<InterventoConScheda[]>([]);

  const [selClienteId, setSelClienteId] = useState<string>("");
  const [selPresidioId, setSelPresidioId] = useState<string>("");

  const [qrCli, setQrCli] = useState<string>("");
  const [qrPres, setQrPres] = useState<string>("");

  useEffect(() => {
    api.clienti.list().then((rows) => {
      setClienti(rows);
      if (rows.length && !selClienteId) setSelClienteId(rows[0].id);
    }).catch(() => {});
    api.presidi.list().then((rows) => {
      setPresidi(rows);
      if (rows.length && !selPresidioId) setSelPresidioId(String(rows[0].id));
    }).catch(() => {});
    api.interventi.list().then(setInterventi).catch(() => {});
  }, []);

  const cliente = useMemo(
    () => clienti.find((c) => c.id === selClienteId) || null,
    [clienti, selClienteId],
  );

  const presidio = useMemo(
    () => presidi.find((p) => String(p.id) === selPresidioId) || null,
    [presidi, selPresidioId],
  );

  const storiaCliente = useMemo(
    () => interventi
      .filter((row) => row.scheda.clienteId === selClienteId)
      .sort((a, b) => (b.scheda.data || "").localeCompare(a.scheda.data || ""))
      .slice(0, 8),
    [interventi, selClienteId],
  );

  const storiaPresidio = useMemo(() => {
    if (!presidio) return [];
    return interventi
      .filter((row) =>
        row.intervento.presidioCodiceSnap === presidio.codice &&
        row.scheda.clienteId === presidio.clienteId,
      )
      .sort((a, b) => (b.scheda.data || "").localeCompare(a.scheda.data || ""))
      .slice(0, 8);
  }, [interventi, presidio]);

  /* ─────── Genera QR cliente ─────── */
  useEffect(() => {
    if (!cliente) { setQrCli(""); return; }
    const url = `${APP_BASE}/clienti/${cliente.id}`;
    toDataURL(url).then(setQrCli).catch(() => setQrCli(""));
  }, [cliente]);

  /* ─────── Genera QR presidio ─────── */
  useEffect(() => {
    if (!presidio) { setQrPres(""); return; }
    const url = `${APP_BASE}/presidi/${presidio.id}`;
    toDataURL(url).then(setQrPres).catch(() => setQrPres(""));
  }, [presidio]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <QrCode className="w-5 h-5 text-primary" /> QR Code
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Codice QR univoco per ogni cliente e presidio — collegamento diretto al registro storico
        </p>
      </div>

      <div className="rounded-lg border bg-emerald-50 border-emerald-200 p-3 mb-6 flex gap-3 items-start">
        <Info className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="text-sm text-emerald-900">
          <b>QR Code univoco</b> per ogni presidio e ogni cliente. Scansionabile da VVF, cliente e organi
          di controllo. Stampa l'etichetta adesiva e attaccala fisicamente al presidio.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* QR Cliente */}
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <User className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">QR Code cliente</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-3">
            Scansionando si vede il registro completo delle manutenzioni effettuate per quel cliente.
          </p>

          <select
            data-testid="select-qr-cliente"
            value={selClienteId}
            onChange={(e) => setSelClienteId(e.target.value)}
            className="w-full mb-3 px-3 py-2 text-sm border rounded-md bg-background"
          >
            {clienti.map((c) => (
              <option key={c.id} value={c.id}>{c.ragioneSociale}</option>
            ))}
          </select>

          <div className="flex gap-4 items-start">
            <div className="bg-secondary/50 border-2 border-dashed border-border rounded-lg p-3 text-center">
              {qrCli ? (
                <img src={qrCli} alt="QR Cliente" width={160} height={160} className="block" data-testid="img-qr-cliente" />
              ) : (
                <div className="w-[160px] h-[160px] flex items-center justify-center text-muted-foreground text-xs">
                  Genera QR…
                </div>
              )}
              <div className="mt-2 text-xs font-semibold truncate max-w-[160px]">
                {cliente?.ragioneSociale || "—"}
              </div>
              <div className="text-[10px] text-muted-foreground">Registro cliente</div>
              <Button
                size="sm"
                variant="default"
                className="mt-2 w-full"
                disabled={!qrCli}
                onClick={() => qrCli && downloadPNG(qrCli, `QR-${cliente?.id || "cliente"}.png`)}
                data-testid="button-download-qr-cliente"
              >
                <Download className="w-3.5 h-3.5 mr-1" /> Scarica PNG
              </Button>
            </div>

            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-2 pb-1 border-b">
                Storico interventi
              </div>
              {storiaCliente.length === 0 ? (
                <div className="text-xs text-muted-foreground py-4 text-center">
                  Nessun intervento registrato
                </div>
              ) : (
                <div className="space-y-1">
                  {storiaCliente.map((row) => (
                    <div key={row.intervento.id} className="flex items-center gap-2 px-2 py-1.5 border rounded text-[11px]">
                      <span className="font-mono text-muted-foreground shrink-0">{formatDateIT(row.scheda.data)}</span>
                      <span className="flex-1 truncate">
                        <b>{row.intervento.presidioCodiceSnap}</b> · {row.scheda.operazione || "—"}
                      </span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {(row.intervento.esito || "—").toUpperCase()}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* QR Presidio */}
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">QR Code presidio singolo</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-3">
            Ogni presidio ha il suo QR univoco — da attaccare fisicamente al presidio con etichetta adesiva.
          </p>

          <select
            data-testid="select-qr-presidio"
            value={selPresidioId}
            onChange={(e) => setSelPresidioId(e.target.value)}
            className="w-full mb-3 px-3 py-2 text-sm border rounded-md bg-background"
          >
            {presidi.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.codice} — {tipoPresidioLabel[p.tipo]} · {p.clienteNome}
              </option>
            ))}
          </select>

          <div className="flex gap-4 items-start">
            <div className="bg-secondary/50 border-2 border-dashed border-border rounded-lg p-3 text-center">
              {qrPres ? (
                <img src={qrPres} alt="QR Presidio" width={160} height={160} className="block" data-testid="img-qr-presidio" />
              ) : (
                <div className="w-[160px] h-[160px] flex items-center justify-center text-muted-foreground text-xs">
                  Genera QR…
                </div>
              )}
              <div className="mt-2 text-xs font-semibold truncate max-w-[160px]">
                {presidio?.codice || "—"}
              </div>
              <div className="text-[10px] text-muted-foreground">Storico presidio</div>
              <Button
                size="sm"
                variant="default"
                className="mt-2 w-full"
                disabled={!qrPres}
                onClick={() => qrPres && downloadPNG(qrPres, `QR-${presidio?.codice || "presidio"}.png`)}
                data-testid="button-download-qr-presidio"
              >
                <Download className="w-3.5 h-3.5 mr-1" /> Scarica PNG
              </Button>
            </div>

            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-2 pb-1 border-b">
                Storico manutenzioni
              </div>
              {storiaPresidio.length === 0 ? (
                <div className="text-xs text-muted-foreground py-4 text-center">
                  Nessun intervento registrato
                </div>
              ) : (
                <div className="space-y-1">
                  {storiaPresidio.map((row) => (
                    <div key={row.intervento.id} className="flex items-center gap-2 px-2 py-1.5 border rounded text-[11px]">
                      <span className="font-mono text-muted-foreground shrink-0">{formatDateIT(row.scheda.data)}</span>
                      <span className="flex-1 truncate">{row.scheda.operazione || "—"}</span>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {(row.intervento.esito || "—").toUpperCase()}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
