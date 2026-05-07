import { useEffect, useState } from "react";
import { confirmDelete } from "@/lib/confirmDelete";
import { useParams, useLocation, useSearch, Link } from "wouter";
import { ChevronLeft, Trash2, ClipboardList, Building2, Printer, Pen, X, Camera, Receipt, FileText, FileDown } from "lucide-react";
import {
  api,
  type SchedaConInterventi,
  type Cliente,
  type Ditta,
  type Tecnico,
  type InterventoFoto,
  esitoLabel,
  esitoColorClass,
} from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import SchedaPrint from "@/components/scheda-print/SchedaPrint";
import { buildWordBlob, downloadBlob, printHtmlInNewWindow } from "@/components/anteprima-scheda/VerbaleScheda";
import FirmaClienteDialog from "@/components/firma/FirmaClienteDialog";
import FotoAnomalie from "@/components/foto/FotoAnomalie";
import { renderToStaticMarkup } from "react-dom/server";

export default function SchedaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const autoPrint = new URLSearchParams(search).get("print") === "1";
  const { toast } = useToast();
  const numId = Number(id);
  const [data, setData] = useState<SchedaConInterventi | null>(null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [ditta, setDitta] = useState<Ditta | null>(null);
  const [tecnico, setTecnico] = useState<Tecnico | null>(null);
  const [foto, setFoto] = useState<InterventoFoto[]>([]);
  const [printDataReady, setPrintDataReady] = useState(false);
  const [firmaOpen, setFirmaOpen] = useState(false);
  const [expandedFoto, setExpandedFoto] = useState<Set<number>>(new Set());

  useEffect(() => {
    let cancelled = false;
    setPrintDataReady(false);
    api.schede.get(numId).then(async (sc) => {
      if (cancelled) return;
      setData(sc);
      const [cli, dit, tecnici, fotos] = await Promise.all([
        api.clienti.get(sc.scheda.clienteId).catch(() => null),
        api.ditta.get().catch(() => null),
        api.tecnici.list().catch(() => [] as Tecnico[]),
        api.schede.foto(numId).catch(() => [] as InterventoFoto[]),
      ]);
      if (cancelled) return;
      setCliente(cli);
      setDitta(dit);
      setFoto(fotos);
      const matched = tecnici.find(t => t.nome.trim().toLowerCase() === sc.scheda.tecnico.trim().toLowerCase());
      setTecnico(matched ?? null);
      setPrintDataReady(true);
      if (autoPrint) {
        setTimeout(() => { try { handlePrintPdf(sc, dit, cli, matched ?? null, fotos); } catch {} }, 500);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numId, autoPrint]);

  function buildPrintTitle(): string {
    if (!data) return "Scheda_manutenzione";
    const dataIso = data.scheda.data || "";
    const m = dataIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dataStr = m ? `${m[3]}-${m[2]}-${m[1]}` : dataIso;
    const slug = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
    // Manteniamo il numero progressivo della scheda all'inizio del nome:
    // l'utente lo usa per ricondurre il PDF al record nel registro.
    const cli = (cliente?.ragioneSociale || data.scheda.clienteId || "").trim();
    const cliShort = slug(cli).slice(0, 40);
    const tipoSlug = slug(data.scheda.tipoScheda || "MANUTENZIONE").slice(0, 40);
    return `Scheda_N${data.scheda.id}_${dataStr}_${tipoSlug}_${cliShort}`;
  }

  // Aggiorna il titolo della pagina (usato come nome file di default su "Salva PDF")
  useEffect(() => {
    if (!data) return;
    const original = document.title;
    document.title = buildPrintTitle();
    return () => { document.title = original; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, cliente]);

  async function handleDelete() {
    if (!confirmDelete("Eliminare definitivamente questa scheda e tutti gli interventi?")) return;
    try {
      await api.schede.delete(numId);
      toast({ title: "Scheda eliminata" });
      setLocation("/schede");
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    }
  }

  // Render della SchedaPrint → HTML sincrono per i builder Word/PDF.
  function renderPrintHtml(
    sc?: SchedaConInterventi | null,
    dit?: Ditta | null,
    cli?: Cliente | null,
    tec?: Tecnico | null,
    fotos?: InterventoFoto[],
  ): string {
    const _data = sc ?? data;
    if (!_data) return "";
    return renderToStaticMarkup(
      <SchedaPrint
        scheda={_data.scheda}
        interventi={_data.interventi}
        cliente={cli ?? cliente}
        ditta={dit ?? ditta}
        tecnico={tec ?? tecnico}
        foto={fotos ?? foto}
      />
    );
  }

  function handleDownloadWord() {
    const html = renderPrintHtml();
    if (!html) return;
    const filename = `${buildPrintTitle()}.doc`;
    const { blob } = buildWordBlob(html, filename);
    downloadBlob(blob, filename);
    toast({ title: "Word scaricato", description: filename });
  }

  function handlePrintPdf(
    sc?: SchedaConInterventi | null,
    dit?: Ditta | null,
    cli?: Cliente | null,
    tec?: Tecnico | null,
    fotos?: InterventoFoto[],
  ) {
    const html = renderPrintHtml(sc, dit, cli, tec, fotos);
    if (!html) {
      toast({ title: "Anteprima non pronta", variant: "destructive" });
      return;
    }
    printHtmlInNewWindow(html, buildPrintTitle());
  }

  async function handleSaveFirma(firmaBase64: string, firmataDal: string) {
    try {
      await api.schede.firma(numId, firmaBase64, firmataDal);
      const sc = await api.schede.get(numId);
      setData(sc);
      toast({ title: "Firma cliente salvata" });
    } catch (err) {
      toast({ title: "Errore salvataggio firma", description: (err as Error).message, variant: "destructive" });
      throw err;
    }
  }

  async function handleRemoveFirma() {
    if (!confirmDelete("Rimuovere la firma cliente apposta su questa scheda?")) return;
    try {
      await api.schede.removeFirma(numId);
      const sc = await api.schede.get(numId);
      setData(sc);
      toast({ title: "Firma rimossa" });
    } catch (err) {
      toast({ title: "Errore", description: (err as Error).message, variant: "destructive" });
    }
  }

  async function handleGeneraPreventivo() {
    try {
      const prev = await api.preventivi.daScheda(numId);
      toast({ title: `Preventivo ${prev.numero} creato`, description: `${prev.voci.length} voci da ${prev.voci.length === 1 ? "anomalia" : "anomalie"}` });
      setLocation(`/preventivi/${prev.id}`);
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    }
  }

  function toggleFoto(interventoId: number) {
    setExpandedFoto(prev => {
      const next = new Set(prev);
      if (next.has(interventoId)) next.delete(interventoId);
      else next.add(interventoId);
      return next;
    });
  }

  if (!data) {
    return <div className="p-6"><div className="animate-pulse h-40 bg-muted rounded" /></div>;
  }

  const { scheda, interventi } = data;
  const fotoByIntervento = new Map<number, InterventoFoto[]>();
  for (const f of foto) {
    const arr = fotoByIntervento.get(f.interventoId) ?? [];
    arr.push(f);
    fotoByIntervento.set(f.interventoId, arr);
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/schede")} className="gap-1.5">
          <ChevronLeft className="w-4 h-4" />Schede
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-medium text-sm">Scheda #{scheda.id}</span>
        <div className="ml-auto flex gap-2 flex-wrap">
          {interventi.some(i => i.esito !== "ok") && (
            <Button variant="outline" size="sm" onClick={handleGeneraPreventivo} data-testid="button-genera-preventivo">
              <Receipt className="w-3.5 h-3.5 mr-1.5" />Genera preventivo
            </Button>
          )}
          <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800" onClick={handleDownloadWord} disabled={!printDataReady} data-testid="button-scarica-word">
            <FileText className="w-3.5 h-3.5 mr-1.5" />Scarica Word
          </Button>
          <Button size="sm" className="bg-red-600 hover:bg-red-700" onClick={() => handlePrintPdf()} disabled={!printDataReady} data-testid="button-scarica-pdf">
            <FileDown className="w-3.5 h-3.5 mr-1.5" />
            {printDataReady ? "Scarica / Stampa PDF" : "Caricamento…"}
          </Button>
          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={handleDelete} data-testid="button-delete-scheda">
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />Elimina
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start gap-3">
              <div className="flex items-center justify-center w-11 h-11 rounded-lg bg-secondary">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-bold text-lg">{scheda.tipoScheda || "Manutenzione"}</h2>
                  <Badge variant="outline">{formatDateIT(scheda.data)}</Badge>
                </div>
                <Link href={`/clienti/${scheda.clienteId}`}>
                  <div className="flex items-center gap-1.5 text-sm text-primary hover:underline cursor-pointer mt-0.5">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{scheda.clienteNome || scheda.clienteId}</span>
                  </div>
                </Link>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-3 text-sm">
            <Item label="Tecnico" value={scheda.tecnico} />
            <Item label="Operazione" value={scheda.operazione || "—"} />
            <Item label="Norma" value={scheda.norma || "—"} />
            <Item label="N° interventi" value={String(scheda.numeroInterventi)} />
            {scheda.noteScheda && <div className="col-span-2"><Item label="Note" value={scheda.noteScheda} /></div>}
            {scheda.firmataDal && <Item label="Firmata da" value={scheda.firmataDal} />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Pen className="w-4 h-4" />Firma cliente
              </CardTitle>
              {scheda.firmaClienteBase64 ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setFirmaOpen(true)} data-testid="button-firma-edit">
                    <Pen className="w-3.5 h-3.5 mr-1.5" />Modifica
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={handleRemoveFirma} data-testid="button-firma-remove">
                    <X className="w-3.5 h-3.5 mr-1.5" />Rimuovi
                  </Button>
                </div>
              ) : (
                <Button size="sm" onClick={() => setFirmaOpen(true)} data-testid="button-firma-open">
                  <Pen className="w-3.5 h-3.5 mr-1.5" />Firma cliente
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {scheda.firmaClienteBase64 ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="rounded border border-border bg-white p-2 inline-block">
                  <img src={scheda.firmaClienteBase64} alt="Firma cliente" className="max-h-24 max-w-xs object-contain" data-testid="img-firma-cliente" />
                </div>
                <div className="text-sm">
                  <p className="font-medium">{scheda.firmataDal || "—"}</p>
                  {scheda.firmaClienteData && (
                    <p className="text-xs text-muted-foreground">
                      Firmata il {formatDateIT(scheda.firmaClienteData.slice(0, 10))}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nessuna firma acquisita. Clicca "Firma cliente" per aprire il pad firma.</p>
            )}
          </CardContent>
        </Card>

        {/* ANTEPRIMA SCHEDA — stessa grafica della stampa originale Brattoli.
            Il PDF e il Word vengono generati esattamente da questo componente. */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Printer className="w-4 h-4" />Anteprima scheda (identica al PDF)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-auto bg-gray-100 p-3 rounded">
              <div className="mx-auto bg-white shadow-md" style={{ width: "1100px", maxWidth: "100%", padding: "16px 20px" }}>
                <SchedaPrint
                  scheda={scheda}
                  interventi={interventi}
                  cliente={cliente}
                  ditta={ditta}
                  tecnico={tecnico}
                  foto={foto}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">Foto anomalie ({interventi.length} interventi)</CardTitle></CardHeader>
          <CardContent>
            <div className="rounded-lg border border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-left font-medium text-muted-foreground px-3 py-2 w-10">#</th>
                    <th className="text-left font-medium text-muted-foreground px-3 py-2">Presidio</th>
                    <th className="text-left font-medium text-muted-foreground px-3 py-2">Esito</th>
                    <th className="text-left font-medium text-muted-foreground px-3 py-2 w-24">Foto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {interventi.map(i => {
                    const fotosI = fotoByIntervento.get(i.id) ?? [];
                    const expanded = expandedFoto.has(i.id);
                    return (
                      <>
                        <tr key={i.id} className="hover:bg-accent/30" data-testid={`intervento-${i.id}`}>
                          <td className="px-3 py-2 text-muted-foreground">{i.numeroProgressivo}</td>
                          <td className="px-3 py-2">
                            {i.presidioId ? (
                              <Link href={`/presidi/${i.presidioId}`}>
                                <div className="cursor-pointer hover:underline flex items-center gap-2">
                                  <Badge variant="outline" className="text-xs font-mono">{i.presidioTipoSnap}</Badge>
                                  <span className="font-medium">{i.presidioCodiceSnap}</span>
                                  {i.matricolaSnap && <span className="text-xs text-muted-foreground font-mono">({i.matricolaSnap})</span>}
                                </div>
                              </Link>
                            ) : (
                              <div>
                                <Badge variant="outline" className="text-xs">{i.presidioTipoSnap}</Badge>
                                <span className="ml-2 text-muted-foreground italic">{i.presidioCodiceSnap}</span>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs border ${esitoColorClass[i.esito] || esitoColorClass.nd}`}>
                              {esitoLabel[i.esito] || i.esito}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <Button
                              size="sm"
                              variant={fotosI.length > 0 ? "default" : "outline"}
                              className="h-7 px-2 text-xs"
                              onClick={() => toggleFoto(i.id)}
                              data-testid={`button-toggle-foto-${i.id}`}
                            >
                              <Camera className="w-3 h-3 mr-1" />
                              {fotosI.length > 0 ? fotosI.length : "+"}
                            </Button>
                          </td>
                        </tr>
                        {expanded && (
                          <tr key={`foto-${i.id}`} className="bg-muted/20">
                            <td colSpan={4} className="px-3 py-3">
                              <FotoAnomalie
                                interventoId={i.id}
                                foto={fotosI}
                                onChange={(updated) => {
                                  const others = foto.filter(f => f.interventoId !== i.id);
                                  setFoto([...others, ...updated]);
                                }}
                              />
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <FirmaClienteDialog
        open={firmaOpen}
        onOpenChange={setFirmaOpen}
        initialFirmataDal={scheda.firmataDal || cliente?.referente || ""}
        onSave={handleSaveFirma}
      />
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
      <p>{value}</p>
    </div>
  );
}
