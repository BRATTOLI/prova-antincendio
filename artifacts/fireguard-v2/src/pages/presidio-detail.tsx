import { useEffect, useState } from "react";
import { useParams, useLocation, Link } from "wouter";
import { ChevronLeft, Download, Edit, Save, X, QrCode, ClipboardList, Printer } from "lucide-react";
import { api, type Presidio, type InterventoConScheda, tipoPresidioLabel, esitoLabel, esitoColorClass } from "@/lib/api";
import { formatDateIT, scadenzaStatus, scadenzaLabel, scadenzaBadgeVariant } from "@/lib/dateUtils";
import { generateQrDataUrl, getPresidioPublicUrl } from "@/lib/qrUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { DymoLabelDialog } from "@/components/dymo/DymoLabelDialog";

export default function PresidioDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const numId = Number(id);
  const [presidio, setPresidio] = useState<Presidio | null>(null);
  const [storico, setStorico] = useState<InterventoConScheda[]>([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Presidio>>({});
  const [saving, setSaving] = useState(false);
  const [qrUrl, setQrUrl] = useState("");
  const [dymoOpen, setDymoOpen] = useState(false);

  useEffect(() => {
    api.presidi.get(numId).then(p => { setPresidio(p); setForm(p); }).catch(() => {});
    api.presidi.storico(numId).then(setStorico).catch(() => {});
  }, [numId]);

  // QR Code dinamico: punta all'URL pubblico del presidio così che, scansionando
  // dal telefono, si apra la pagina del presidio nel gestionale.
  useEffect(() => {
    generateQrDataUrl(getPresidioPublicUrl(id), { width: 240 }).then(setQrUrl).catch(() => {});
  }, [id]);

  function set(k: string, v: string | number | null) { setForm(f => ({ ...f, [k]: v })); }

  async function handleSave() {
    setSaving(true);
    try {
      const { dettagliRei, dettagliUes, clienteNome, ...payload } = form;
      const updated = await api.presidi.update(numId, payload);
      setPresidio(updated); setForm(updated);
      setEditing(false);
      toast({ title: "Presidio aggiornato" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  function downloadQr() {
    const link = document.createElement("a");
    link.href = qrUrl;
    link.download = `qr-${presidio?.codice || id}.png`;
    link.click();
  }

  if (!presidio) {
    return <div className="p-6"><div className="animate-pulse h-40 bg-muted rounded" /></div>;
  }

  const stato = scadenzaStatus(presidio.prossimaScadenza);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/presidi")} className="gap-1.5">
          <ChevronLeft className="w-4 h-4" />Presidi
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-medium text-sm">{presidio.codice}</span>
        <div className="ml-auto flex gap-2">
          {editing ? (
            <>
              <Button variant="outline" size="sm" onClick={() => { setEditing(false); setForm(presidio); }}><X className="w-3.5 h-3.5 mr-1.5" />Annulla</Button>
              <Button size="sm" onClick={handleSave} disabled={saving}><Save className="w-3.5 h-3.5 mr-1.5" />{saving ? "Salvo..." : "Salva"}</Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)} data-testid="button-edit-presidio"><Edit className="w-3.5 h-3.5 mr-1.5" />Modifica</Button>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardContent className="p-5">
              <div className="flex items-start gap-4 mb-4">
                <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-secondary shrink-0">
                  <span className="text-base font-bold text-muted-foreground">{presidio.tipo}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-bold text-lg">{tipoPresidioLabel[presidio.tipo]}</h2>
                    {presidio.prossimaScadenza && <Badge variant={scadenzaBadgeVariant(stato)} className="text-xs">{scadenzaLabel(stato)}</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">{presidio.codice}</p>
                  {presidio.clienteId && (
                    <Link href={`/clienti/${presidio.clienteId}`}>
                      <span className="text-xs text-primary underline cursor-pointer">{presidio.clienteNome || presidio.clienteId}</span>
                    </Link>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <Field label="Codice" editing={editing} value={form.codice ?? ""} onChange={v => set("codice", v)} display={presidio.codice || "—"} />
                <Field label="Ubicazione" editing={editing} value={form.ubicazione ?? ""} onChange={v => set("ubicazione", v)} display={presidio.ubicazione || "—"} />
                <Field label="Matricola" editing={editing} value={form.matricola ?? ""} onChange={v => set("matricola", v)} display={presidio.matricola || "—"} />
                <Field label="Costruttore" editing={editing} value={form.costruttore ?? ""} onChange={v => set("costruttore", v)} display={presidio.costruttore || "—"} />
                <Field label="Anno produzione" editing={editing} type="number" value={form.annoProduzione ?? ""} onChange={v => set("annoProduzione", v ? parseInt(v) : null)} display={presidio.annoProduzione?.toString() || "—"} />
                <Field label="Anno fine vita" editing={editing} type="number" value={form.annoVitaFine ?? ""} onChange={v => set("annoVitaFine", v ? parseInt(v) : null)} display={presidio.annoVitaFine?.toString() || "—"} />
                <Field label="Anno revisione" editing={editing} type="number" value={form.annoRevisione ?? ""} onChange={v => set("annoRevisione", v ? parseInt(v) : null)} display={presidio.annoRevisione?.toString() || "—"} />
                <Field label="Anno collaudo" editing={editing} type="number" value={form.annoCollaudo ?? ""} onChange={v => set("annoCollaudo", v ? parseInt(v) : null)} display={presidio.annoCollaudo?.toString() || "—"} />
                <Field label="Ultima verifica" editing={editing} type="date" value={form.ultimaVerifica ?? ""} onChange={v => set("ultimaVerifica", v || null)} display={formatDateIT(presidio.ultimaVerifica)} />
                <Field label="Prossima scadenza" editing={editing} type="date" value={form.prossimaScadenza ?? ""} onChange={v => set("prossimaScadenza", v || null)} display={formatDateIT(presidio.prossimaScadenza)} />
                {presidio.tipo === "EST" && (
                  <>
                    <Field label="Agente estinguente" editing={editing} value={form.agenteEstinguente ?? ""} onChange={v => set("agenteEstinguente", v)} display={presidio.agenteEstinguente || "—"} />
                    <Field label="Peso (kg)" editing={editing} value={form.pesoKg ?? ""} onChange={v => set("pesoKg", v)} display={presidio.pesoKg || "—"} />
                    <Field label="Peso totale (kg)" editing={editing} value={form.pesoTotaleKg ?? ""} onChange={v => set("pesoTotaleKg", v)} display={presidio.pesoTotaleKg || "—"} />
                    <Field label="Omologazione" editing={editing} value={form.omologazione ?? ""} onChange={v => set("omologazione", v)} display={presidio.omologazione || "—"} />
                  </>
                )}
                {(presidio.note || editing) && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground mb-0.5">Note</p>
                    {editing ? <textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={form.note ?? ""} onChange={e => set("note", e.target.value)} /> : <p>{presidio.note || "—"}</p>}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {presidio.dettagliRei && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">Dettagli porta REI</CardTitle></CardHeader>
              <CardContent className="grid sm:grid-cols-2 gap-3 text-sm">
                <DetailItem label="Tipo REI" value={presidio.dettagliRei.tipoRei} />
                <DetailItem label="Ante" value={presidio.dettagliRei.ante} />
                <DetailItem label="Marcatura CE" value={presidio.dettagliRei.marcaCe} />
                <DetailItem label="Chiudiporta" value={presidio.dettagliRei.chiudiporta} />
                <DetailItem label="Dinamometro libera" value={presidio.dettagliRei.dinamometroLibera} />
                <DetailItem label="Dinamometro pressione" value={presidio.dettagliRei.dinamometroPressione} />
                <DetailItem label="Viteria" value={presidio.dettagliRei.viteria} />
                <DetailItem label="Cerniere" value={presidio.dettagliRei.cerniere} />
                <DetailItem label="Ossidazione" value={presidio.dettagliRei.ossidazione} />
                <DetailItem label="Verniciatura" value={presidio.dettagliRei.verniciatura} />
                <DetailItem label="Guarnizioni termoespandenti" value={presidio.dettagliRei.guarnizioniTermoespandenti} />
                <DetailItem label="Guarnizioni di battuta" value={presidio.dettagliRei.guarnizioniBattuta} />
                <DetailItem label="Coordinatore chiusura" value={presidio.dettagliRei.coordinatoreChiusura} />
                <DetailItem label="Gioco porta/telaio" value={presidio.dettagliRei.giocoPortaTelaio} />
                <DetailItem label="Integrità meccanica" value={presidio.dettagliRei.integritaMeccanica} />
                <DetailItem label="Rientro scrocchi" value={presidio.dettagliRei.rientroScrocchi} />
                <DetailItem label="Manutenzione eseguita" value={presidio.dettagliRei.manutenzioneEseguita} />
                <DetailItem label="Barra altezza" value={presidio.dettagliRei.barraAltezza} />
                <DetailItem label="Barra lunghezza" value={presidio.dettagliRei.barraLunghezza} />
              </CardContent>
            </Card>
          )}

          {presidio.dettagliUes && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">Dettagli uscita di sicurezza</CardTitle></CardHeader>
              <CardContent className="grid sm:grid-cols-2 gap-3 text-sm">
                <DetailItem label="Dispositivo" value={presidio.dettagliUes.dispositivo} />
                <DetailItem label="Tipo UES" value={presidio.dettagliUes.tipoUes} />
                <DetailItem label="Ante" value={presidio.dettagliUes.ante} />
                <DetailItem label="Marcatura CE" value={presidio.dettagliUes.marcaCe} />
                <DetailItem label="Dinamometro libera" value={presidio.dettagliUes.dinamometroLibera} />
                <DetailItem label="Dinamometro pressione" value={presidio.dettagliUes.dinamometroPressione} />
                <DetailItem label="Viteria" value={presidio.dettagliUes.viteria} />
                <DetailItem label="Cerniere" value={presidio.dettagliUes.cerniere} />
                <DetailItem label="Ossidazione" value={presidio.dettagliUes.ossidazione} />
                <DetailItem label="Verniciatura" value={presidio.dettagliUes.verniciatura} />
                <DetailItem label="Integrità meccanica" value={presidio.dettagliUes.integritaMeccanica} />
                <DetailItem label="Rientro scrocchi" value={presidio.dettagliUes.rientroScrocchi} />
                <DetailItem label="Manutenzione eseguita" value={presidio.dettagliUes.manutenzioneEseguita} />
                <DetailItem label="Barra altezza" value={presidio.dettagliUes.barraAltezza} />
                <DetailItem label="Barra lunghezza" value={presidio.dettagliUes.barraLunghezza} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ClipboardList className="w-4 h-4" />Storico interventi ({storico.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {storico.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Nessun intervento registrato</p>
              ) : (
                <div className="divide-y divide-border">
                  {storico.map(({ intervento, scheda }) => (
                    <Link key={intervento.id} href={`/schede/${scheda.id}`}>
                      <div className="flex items-center gap-3 py-3 cursor-pointer hover:bg-accent/30 -mx-2 px-2 rounded transition-colors text-sm">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs border shrink-0 ${esitoColorClass[intervento.esito] || esitoColorClass.nd}`}>
                          {esitoLabel[intervento.esito] || intervento.esito}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{scheda.operazione || scheda.tipoScheda}</p>
                          <p className="text-xs text-muted-foreground truncate">{scheda.tecnico}{intervento.note ? ` — ${intervento.note}` : ""}</p>
                        </div>
                        <p className="text-xs text-muted-foreground shrink-0">{formatDateIT(scheda.data)}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <QrCode className="w-4 h-4" />QR Code
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-3">
              {qrUrl ? (
                <>
                  <img src={qrUrl} alt="QR Code" className="rounded-lg border border-border" width={160} height={160} data-testid="img-qr-code" />
                  <p className="text-xs text-muted-foreground text-center font-mono">{presidio.codice}</p>
                  <Button size="sm" onClick={() => setDymoOpen(true)} className="w-full" data-testid="button-stampa-dymo">
                    <Printer className="w-3.5 h-3.5 mr-2" />Stampa Targhetta Dymo
                  </Button>
                  <Button variant="outline" size="sm" onClick={downloadQr} className="w-full" data-testid="button-download-qr">
                    <Download className="w-3.5 h-3.5 mr-2" />Scarica QR (PNG)
                  </Button>
                </>
              ) : (
                <div className="w-40 h-40 bg-muted rounded-lg flex items-center justify-center">
                  <QrCode className="w-10 h-10 text-muted-foreground/30" />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <DymoLabelDialog presidio={presidio} open={dymoOpen} onOpenChange={setDymoOpen} />
    </div>
  );
}

function Field({ label, editing, value, onChange, display, type }: {
  label: string; editing: boolean; value: string | number; onChange: (v: string) => void; display: string; type?: string;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
      {editing ? <Input type={type || "text"} value={value} onChange={e => onChange(e.target.value)} className="h-7 text-sm" /> : <p>{display}</p>}
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
      <p className="text-sm">{value || "—"}</p>
    </div>
  );
}
