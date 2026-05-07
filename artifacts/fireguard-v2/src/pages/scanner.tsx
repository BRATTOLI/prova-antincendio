import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Html5Qrcode, type Html5QrcodeCameraScanConfig } from "html5-qrcode";
import { ScanLine, AlertCircle, CheckCircle2, Camera, KeySquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const REGION_ID = "qr-reader-region";

function parsePresidioId(text: string): number | null {
  // 1) URL completo .../presidi/123 o .../presidi/123?... o .../presidi/123#...
  const m = text.match(/\/presidi\/(\d+)(?:[?#/].*)?$/i);
  if (m) return Number(m[1]);
  // 2) Numero puro
  if (/^\d+$/.test(text.trim())) return Number(text.trim());
  return null;
}

export default function ScannerPage() {
  const [, setLocation] = useLocation();
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const scannerRef = useRef<Html5Qrcode | null>(null);

  async function start() {
    setError(null);
    setLastResult(null);
    try {
      const scanner = new Html5Qrcode(REGION_ID, { verbose: false });
      scannerRef.current = scanner;
      const config: Html5QrcodeCameraScanConfig = {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      };
      await scanner.start(
        { facingMode: "environment" },
        config,
        (decodedText) => {
          setLastResult(decodedText);
          const id = parsePresidioId(decodedText);
          if (id != null) {
            stop().then(() => setLocation(`/presidi/${id}`));
          } else {
            setError(`Codice non riconosciuto: "${decodedText}". Atteso URL .../presidi/{id} o ID numerico.`);
          }
        },
        () => { /* scan failure: ignora rumore */ },
      );
      setScanning(true);
    } catch (err) {
      const msg = (err as Error).message || String(err);
      if (/permission|denied|notallowed/i.test(msg)) {
        setError("Permesso fotocamera negato. Abilita l'accesso alla camera nel browser.");
      } else if (/notfound|no camera/i.test(msg)) {
        setError("Nessuna fotocamera rilevata sul dispositivo.");
      } else {
        setError(`Avvio scanner fallito: ${msg}`);
      }
      scannerRef.current = null;
    }
  }

  async function stop() {
    const s = scannerRef.current;
    if (!s) return;
    try {
      if (s.isScanning) await s.stop();
      await s.clear();
    } catch { /* niente */ }
    scannerRef.current = null;
    setScanning(false);
  }

  useEffect(() => {
    return () => { void stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submitManual() {
    const id = parsePresidioId(manualCode);
    if (id != null) {
      setLocation(`/presidi/${id}`);
    } else {
      setError(`Codice non riconosciuto: "${manualCode}".`);
    }
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-secondary">
          <ScanLine className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold">Scanner QR</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Inquadra il QR di un presidio per aprirlo direttamente</p>
        </div>
      </div>

      <Card className="mb-4">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2"><Camera className="w-4 h-4" />Fotocamera</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg overflow-hidden bg-black aspect-square mb-3" id={REGION_ID} />
          <div className="flex gap-2">
            {!scanning ? (
              <Button onClick={start} className="flex-1" data-testid="button-start-scanner">
                <Camera className="w-4 h-4 mr-2" />Avvia scanner
              </Button>
            ) : (
              <Button onClick={stop} variant="outline" className="flex-1" data-testid="button-stop-scanner">
                Interrompi scanner
              </Button>
            )}
          </div>

          {error && (
            <div className="mt-3 flex items-start gap-2 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {lastResult && !error && (
            <div className="mt-3 flex items-start gap-2 p-3 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-all">Riconosciuto: {lastResult}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2"><KeySquare className="w-4 h-4" />Inserimento manuale</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              placeholder="ID presidio o URL completo"
              value={manualCode}
              onChange={e => setManualCode(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") submitManual(); }}
              data-testid="input-manual-code"
            />
            <Button onClick={submitManual} disabled={!manualCode.trim()} data-testid="button-manual-submit">Apri</Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Suggerimento: usa la pagina QR Code per generare le etichette dei presidi.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
