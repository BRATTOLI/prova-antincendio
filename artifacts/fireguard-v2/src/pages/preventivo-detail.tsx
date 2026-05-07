import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { ChevronLeft, FileDown, Save, Plus, Trash2, Mail, Receipt } from "lucide-react";
import jsPDF from "jspdf";
import { api, type PreventivoFull, type Ricambio, type Ditta } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

type VoceForm = {
  ricambioId?: number | null;
  presidioId?: number | null;
  codice: string;
  descrizione: string;
  unita: string;
  quantita: string;
  prezzoUnitario: string;
  motivo: string;
};

function fmtEuro(v: string | number): string {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? `€ ${n.toFixed(2)}` : "€ 0,00";
}

function num(v: string | number): number {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : 0;
}

const STATI = ["bozza", "inviato", "accettato", "rifiutato"] as const;

export default function PreventivoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [prev, setPrev] = useState<PreventivoFull | null>(null);
  const [ricambi, setRicambi] = useState<Ricambio[]>([]);
  const [voci, setVoci] = useState<VoceForm[]>([]);
  const [oggetto, setOggetto] = useState("");
  const [note, setNote] = useState("");
  const [iva, setIva] = useState("22");
  const [stato, setStato] = useState<typeof STATI[number]>("bozza");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.preventivi.get(Number(id)).then(p => {
      setPrev(p);
      setOggetto(p.oggetto);
      setNote(p.note);
      setIva(p.iva);
      setStato(p.stato as typeof STATI[number]);
      setVoci(p.voci.map(v => ({
        ricambioId: v.ricambioId, presidioId: v.presidioId,
        codice: v.codice, descrizione: v.descrizione, unita: v.unita,
        quantita: v.quantita, prezzoUnitario: v.prezzoUnitario, motivo: v.motivo,
      })));
    }).catch(err => toast({ title: (err as Error).message, variant: "destructive" }));
    api.ricambi.list().then(setRicambi).catch(() => {});
  }, [id, toast]);

  function setVoce(idx: number, patch: Partial<VoceForm>) {
    setVoci(prev => prev.map((v, i) => i === idx ? { ...v, ...patch } : v));
  }

  function addVoce() {
    setVoci(prev => [...prev, {
      ricambioId: null, presidioId: null, codice: "",
      descrizione: "", unita: "pz", quantita: "1", prezzoUnitario: "0", motivo: "",
    }]);
  }

  function removeVoce(idx: number) {
    setVoci(prev => prev.filter((_, i) => i !== idx));
  }

  function pickRicambio(idx: number, ricambioId: string) {
    if (!ricambioId) {
      setVoce(idx, { ricambioId: null });
      return;
    }
    const r = ricambi.find(x => x.id === Number(ricambioId));
    if (r) {
      setVoce(idx, {
        ricambioId: r.id,
        codice: r.codice,
        descrizione: r.descrizione,
        unita: r.unita,
        prezzoUnitario: r.prezzoUnitario,
      });
    }
  }

  const totImp = voci.reduce((acc, v) => acc + num(v.quantita) * num(v.prezzoUnitario), 0);
  const totIva = totImp * (num(iva) / 100);
  const totFin = totImp + totIva;

  async function handleSave() {
    if (!prev) return;
    setSaving(true);
    try {
      const updated = await api.preventivi.update(prev.id, {
        oggetto, note, iva, stato, voci,
      });
      setPrev(updated);
      toast({ title: "Preventivo salvato" });
    } catch (err) {
      toast({ title: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function handlePDF() {
    if (!prev) return;
    let ditta: Ditta | null = null;
    try { ditta = await api.ditta.get(); } catch { /* ditta facoltativa */ }
    generaPDF(prev, voci, oggetto, note, iva, totImp, totIva, totFin, ditta);
  }

  function handleEmail() {
    if (!prev) return;
    const dest = prev.cliente.email || "";
    const subject = encodeURIComponent(`Preventivo ${prev.numero} - ${oggetto}`);
    const body = encodeURIComponent(
      `Spett.le ${prev.cliente.ragioneSociale},\n\n` +
      `in allegato il preventivo n. ${prev.numero} del ${formatDateIT(prev.data)}.\n` +
      `Oggetto: ${oggetto}\n` +
      `Importo totale: ${fmtEuro(totFin)} (IVA ${iva}% inclusa)\n\n` +
      `${note}\n\n` +
      `Cordiali saluti.`,
    );
    window.location.href = `mailto:${dest}?subject=${subject}&body=${body}`;
  }

  if (!prev) {
    return <div className="p-6"><div className="animate-pulse h-64 bg-muted rounded" /></div>;
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/preventivi")} className="gap-1.5">
          <ChevronLeft className="w-4 h-4" />Preventivi
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-mono font-semibold">{prev.numero}</span>
        <Badge variant="outline" className="text-xs">{stato}</Badge>
        <div className="ml-auto flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={handleEmail} disabled={!prev.cliente.email}>
            <Mail className="w-3.5 h-3.5 mr-1.5" />Email
          </Button>
          <Button variant="outline" size="sm" onClick={handlePDF} data-testid="button-pdf-preventivo">
            <FileDown className="w-3.5 h-3.5 mr-1.5" />Scarica PDF
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving} data-testid="button-save-preventivo-detail">
            <Save className="w-3.5 h-3.5 mr-1.5" />{saving ? "Salvo..." : "Salva"}
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2"><Receipt className="w-4 h-4" />Dati preventivo</CardTitle>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Cliente</p>
              <p className="font-medium">{prev.cliente.ragioneSociale}</p>
              <p className="text-xs text-muted-foreground">{prev.cliente.indirizzo}{prev.cliente.cap && `, ${prev.cliente.cap}`} {prev.cliente.comune || prev.cliente.paese}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Data</p>
              <p>{formatDateIT(prev.data)}</p>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <Label>Oggetto</Label>
              <Input value={oggetto} onChange={e => setOggetto(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Stato</Label>
              <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={stato} onChange={e => setStato(e.target.value as typeof STATI[number])}>
                {STATI.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>IVA %</Label>
              <Input type="number" step="0.01" value={iva} onChange={e => setIva(e.target.value)} />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <Label>Note</Label>
              <textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={note} onChange={e => setNote(e.target.value)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">Totali</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Imponibile</span>
              <span className="font-mono">{fmtEuro(totImp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">IVA ({iva}%)</span>
              <span className="font-mono">{fmtEuro(totIva)}</span>
            </div>
            <div className="border-t pt-2 flex justify-between text-base">
              <span className="font-semibold">Totale</span>
              <span className="font-mono font-bold">{fmtEuro(totFin)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-sm font-semibold">Voci ({voci.length})</CardTitle>
          <Button variant="outline" size="sm" onClick={addVoce} data-testid="button-add-voce">
            <Plus className="w-3.5 h-3.5 mr-1.5" />Aggiungi voce
          </Button>
        </CardHeader>
        <CardContent>
          {voci.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Nessuna voce — aggiungile manualmente o genera dalle anomalie di una scheda.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[800px]">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th className="text-left px-2 py-2 font-medium">Ricambio</th>
                    <th className="text-left px-2 py-2 font-medium">Descrizione</th>
                    <th className="text-right px-2 py-2 font-medium w-20">Q.tà</th>
                    <th className="text-right px-2 py-2 font-medium w-28">Prezzo</th>
                    <th className="text-right px-2 py-2 font-medium w-28">Totale</th>
                    <th className="px-2 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {voci.map((v, idx) => {
                    const tot = num(v.quantita) * num(v.prezzoUnitario);
                    return (
                      <tr key={idx} className="border-t border-border align-top" data-testid={`row-voce-${idx}`}>
                        <td className="px-2 py-2">
                          <select className="w-full h-8 rounded border border-input bg-background px-2 text-xs" value={v.ricambioId ?? ""} onChange={e => pickRicambio(idx, e.target.value)}>
                            <option value="">— Manuale —</option>
                            {ricambi.map(r => <option key={r.id} value={r.id}>{r.codice} - {r.descrizione.substring(0, 40)}</option>)}
                          </select>
                          {v.motivo && <p className="text-[10px] text-muted-foreground mt-1">{v.motivo}</p>}
                        </td>
                        <td className="px-2 py-2">
                          <Input value={v.descrizione} onChange={e => setVoce(idx, { descrizione: e.target.value })} className="h-8 text-xs" placeholder="Descrizione voce" />
                        </td>
                        <td className="px-2 py-2">
                          <Input type="number" step="0.01" value={v.quantita} onChange={e => setVoce(idx, { quantita: e.target.value })} className="h-8 text-xs text-right" />
                        </td>
                        <td className="px-2 py-2">
                          <Input type="number" step="0.01" value={v.prezzoUnitario} onChange={e => setVoce(idx, { prezzoUnitario: e.target.value })} className="h-8 text-xs text-right" />
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-xs">{fmtEuro(tot)}</td>
                        <td className="px-2 py-2">
                          <button onClick={() => removeVoce(idx)} className="p-1.5 rounded hover:bg-destructive/10 hover:text-destructive" data-testid={`button-remove-voce-${idx}`}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ── PDF Generation ────────────────────────────────────────────────────────
function generaPDF(
  prev: PreventivoFull,
  voci: VoceForm[],
  oggetto: string,
  note: string,
  iva: string,
  totImp: number,
  totIva: number,
  totFin: number,
  ditta: Ditta | null,
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  let y = 15;

  // Header ditta
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(ditta?.ragioneSociale || "3E Antincendio", 15, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  if (ditta) {
    if (ditta.indirizzo) { doc.text(ditta.indirizzo, 15, y); y += 4; }
    if (ditta.citta)     { doc.text(ditta.citta, 15, y);     y += 4; }
    const contatti = [ditta.telefono, ditta.email].filter(Boolean).join(" — ");
    if (contatti) { doc.text(contatti, 15, y); y += 4; }
    if (ditta.piva) { doc.text(`P.IVA ${ditta.piva}`, 15, y); y += 4; }
  }

  // Numero / data (a destra)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`PREVENTIVO ${prev.numero}`, W - 15, 15, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Data: ${formatDateIT(prev.data)}`, W - 15, 21, { align: "right" });

  y = Math.max(y, 35) + 4;

  // Cliente box
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.2);
  doc.rect(15, y, W - 30, 20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Spett.le Cliente", 17, y + 4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(prev.cliente.ragioneSociale, 17, y + 9);
  doc.setFontSize(8);
  const indirizzo = `${prev.cliente.indirizzo}${prev.cliente.cap ? ", " + prev.cliente.cap : ""} ${prev.cliente.comune || prev.cliente.paese}`.trim();
  if (indirizzo) doc.text(indirizzo, 17, y + 13);
  if (prev.cliente.piva) doc.text(`P.IVA ${prev.cliente.piva}`, 17, y + 17);
  y += 25;

  // Oggetto
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Oggetto:", 15, y);
  doc.setFont("helvetica", "normal");
  doc.text(oggetto, 32, y);
  y += 8;

  // Tabella voci
  const cols = [
    { x: 15,  w: 25,  label: "Cod.",   align: "left" as const },
    { x: 40,  w: 90,  label: "Descrizione", align: "left" as const },
    { x: 130, w: 12,  label: "U.M.",   align: "center" as const },
    { x: 142, w: 14,  label: "Q.tà",   align: "right" as const },
    { x: 156, w: 18,  label: "Prezzo", align: "right" as const },
    { x: 174, w: 21,  label: "Totale", align: "right" as const },
  ];
  doc.setFillColor(240, 240, 240);
  doc.rect(15, y, W - 30, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  for (const c of cols) {
    const tx = c.align === "right" ? c.x + c.w - 1 : c.align === "center" ? c.x + c.w / 2 : c.x + 1;
    doc.text(c.label, tx, y + 4.5, { align: c.align });
  }
  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  for (const v of voci) {
    const tot = num(v.quantita) * num(v.prezzoUnitario);
    const descLines = doc.splitTextToSize(v.descrizione, cols[1].w - 2) as string[];
    const motivoLines = v.motivo ? doc.splitTextToSize(v.motivo, cols[1].w - 2) as string[] : [];
    const rowH = Math.max(5, descLines.length * 3.5 + motivoLines.length * 3);

    if (y + rowH > 270) { doc.addPage(); y = 15; }

    doc.text(v.codice || "—", cols[0].x + 1, y + 3.5);
    descLines.forEach((line, i) => doc.text(line, cols[1].x + 1, y + 3.5 + i * 3.5));
    if (motivoLines.length > 0) {
      doc.setTextColor(120, 120, 120);
      doc.setFontSize(7);
      motivoLines.forEach((line, i) => doc.text(line, cols[1].x + 1, y + 3.5 + descLines.length * 3.5 + i * 3));
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(8);
    }
    doc.text(v.unita || "pz", cols[2].x + cols[2].w / 2, y + 3.5, { align: "center" });
    doc.text(num(v.quantita).toFixed(2), cols[3].x + cols[3].w - 1, y + 3.5, { align: "right" });
    doc.text(fmtEuro(v.prezzoUnitario), cols[4].x + cols[4].w - 1, y + 3.5, { align: "right" });
    doc.text(fmtEuro(tot), cols[5].x + cols[5].w - 1, y + 3.5, { align: "right" });

    y += rowH;
    doc.setDrawColor(220, 220, 220);
    doc.line(15, y, W - 15, y);
  }

  // Totali
  if (y + 28 > 280) { doc.addPage(); y = 15; }
  y += 4;
  const labelX = W - 65;
  const valX = W - 15;
  doc.setFontSize(9);
  doc.text("Imponibile", labelX, y);
  doc.text(fmtEuro(totImp), valX, y, { align: "right" });
  y += 5;
  doc.text(`IVA ${iva}%`, labelX, y);
  doc.text(fmtEuro(totIva), valX, y, { align: "right" });
  y += 5;
  doc.setDrawColor(0, 0, 0);
  doc.line(labelX, y - 1, valX, y - 1);
  y += 3;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("TOTALE", labelX, y);
  doc.text(fmtEuro(totFin), valX, y, { align: "right" });

  // Note
  if (note) {
    y += 12;
    if (y > 270) { doc.addPage(); y = 15; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("Note:", 15, y);
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const noteLines = doc.splitTextToSize(note, W - 30) as string[];
    noteLines.forEach((l, i) => doc.text(l, 15, y + i * 3.5));
  }

  // Footer
  const pages = (doc.internal as unknown as { getNumberOfPages: () => number }).getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(`Pagina ${p} di ${pages} — generato con 3E Antincendio`, W / 2, 290, { align: "center" });
  }

  doc.save(`${prev.numero}.pdf`);
}
