import { useEffect, useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eraser, Check } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFirmataDal?: string;
  onSave: (firmaBase64: string, firmataDal: string) => Promise<void> | void;
}

export default function FirmaClienteDialog({ open, onOpenChange, initialFirmataDal, onSave }: Props) {
  const sigRef = useRef<SignatureCanvas | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [firmataDal, setFirmataDal] = useState(initialFirmataDal ?? "");
  const [saving, setSaving] = useState(false);
  const [size, setSize] = useState({ w: 600, h: 220 });

  useEffect(() => {
    if (open) setFirmataDal(initialFirmataDal ?? "");
  }, [open, initialFirmataDal]);

  // Resize il canvas alla larghezza del wrapper quando si apre
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      const w = wrapperRef.current?.clientWidth ?? 600;
      setSize({ w: Math.max(280, Math.floor(w)), h: 220 });
    }, 50);
    return () => window.clearTimeout(id);
  }, [open]);

  function handleClear() {
    sigRef.current?.clear();
  }

  async function handleSave() {
    const sig = sigRef.current;
    if (!sig || sig.isEmpty()) {
      alert("Apporre la firma prima di salvare.");
      return;
    }
    if (!firmataDal.trim()) {
      alert("Indicare il nome di chi firma.");
      return;
    }
    const dataUrl = sig.getCanvas().toDataURL("image/png");
    setSaving(true);
    try {
      await onSave(dataUrl, firmataDal.trim());
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Firma cliente</DialogTitle>
          <DialogDescription>
            Far firmare il cliente sull'area sottostante. Usare dito o stilo su touchscreen, oppure il mouse.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label htmlFor="firmata-dal" className="text-sm">Nome / qualifica firmatario</Label>
            <Input
              id="firmata-dal"
              value={firmataDal}
              onChange={(e) => setFirmataDal(e.target.value)}
              placeholder="Es. Mario Rossi - Resp. Sicurezza"
              className="mt-1"
              data-testid="input-firmata-dal"
            />
          </div>

          <div ref={wrapperRef} className="rounded-md border-2 border-dashed border-border bg-white">
            <SignatureCanvas
              ref={sigRef}
              penColor="#0a0a0a"
              canvasProps={{
                width: size.w,
                height: size.h,
                className: "block touch-none",
                "data-testid": "signature-canvas",
              } as React.CanvasHTMLAttributes<HTMLCanvasElement>}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Suggerimento: ruota il dispositivo in orizzontale per uno spazio firma più ampio.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={handleClear} data-testid="button-firma-clear">
            <Eraser className="w-4 h-4 mr-1.5" />Pulisci
          </Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annulla</Button>
          <Button type="button" onClick={handleSave} disabled={saving} data-testid="button-firma-save">
            <Check className="w-4 h-4 mr-1.5" />{saving ? "Salvataggio…" : "Salva firma"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
