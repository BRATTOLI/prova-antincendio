import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from "react";

// Boundary minimale: cattura un crash di rendering nella scheda di stampa e
// mostra il dettaglio invece di lasciare il body bianco.
class PrintErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error("[SchedaPrint crash]", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="border-2 border-red-500 bg-red-50 text-red-900 p-4 rounded text-sm">
          <div className="font-bold mb-2">⚠ Errore nel rendering della scheda</div>
          <pre className="whitespace-pre-wrap text-xs">{String(this.state.error?.message ?? this.state.error)}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}
import { Save, FileText, Edit3, RotateCcw, FileDown, X, Printer } from "lucide-react";
import type { Cliente, Ditta, Tecnico, SchedaManutenzione, InterventoSnap } from "@/lib/api";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { OPERAZIONI_EST, TIPI_PRESIDIO_INFO, type TipoOperazione } from "@/lib/normativa";
import SchedaPrint from "@/components/scheda-print/SchedaPrint";
import {
  type RigaPreview,
  VERBALE_DEFAULTS,
  buildWordBlob,
  downloadBlob,
  printHtmlInNewWindow,
} from "./VerbaleScheda";

export type { RigaPreview } from "./VerbaleScheda";

interface Props {
  open: boolean;
  onClose: () => void;
  onConferma: (testi: { notaBene: string; dichiarazione: string; noteScheda: string }) => Promise<void> | void;

  cliente: Cliente | null;
  tecnicoNome: string;
  tecnicoObj?: Tecnico | null;
  data: string;
  tipoOperazione: TipoOperazione;
  tipoPres: string;
  noteSchedaIniziale: string;
  righe: RigaPreview[];
  saving?: boolean;

  onModificaGriglia: () => void;
  onResetIntestazioni: (newNote: string) => void;
}

// Converte una RigaPreview (formato registro) in un InterventoSnap "fittizio"
// così SchedaPrint può renderizzare l'anteprima identica alla stampa storico.
function rigaToInterventoSnap(r: RigaPreview, idx: number, dataScheda: string): InterventoSnap {
  // calcoli rev/coll/vita: se l'utente ha messo override, li uso, altrimenti li
  // calcolo dall'anno produzione (5/10/18 anni come UNI 9994-1).
  const annoProd = r.annoProduzione?.trim() ? Number(r.annoProduzione.trim()) : null;
  const rev = r.revAnno?.trim() || (annoProd ? String(annoProd + 5) : "");
  const col = r.collAnno?.trim() || (annoProd ? String(annoProd + 10) : "");
  const vita = r.vitaAnno?.trim() || (annoProd ? String(annoProd + 18) : "");
  return {
    id: -(idx + 1), // id negativo: anteprima, non esiste in DB
    schedaId: 0,
    presidioId: r.presidio.id,
    numeroProgressivo: idx + 1,
    esito: r.esito,
    note: r.note || "",
    prossimaScadenza: r.prossimaScadenza || null,
    presidioCodiceSnap: r.presidio.codice || "",
    presidioTipoSnap: r.presidio.tipo || "",
    ubicazioneSnap: r.ubicazione || "",
    matricolaSnap: r.matricola || "",
    costruttoreSnap: r.costruttore || "",
    annoProduzioneSnap: annoProd,
    agenteSnap: r.agente || "",
    pesoSnap: r.pesoKg || "",
    pesoTotaleSnap: r.pesoTotaleKg || "",
    revEffettuataSnap: rev,
    revProssimaSnap: "",
    collaudoEffettuatoSnap: col,
    vitaSnap: vita,
    createdAt: dataScheda,
  };
}

export default function AnteprimaSchedaDialog({
  open, onClose, onConferma,
  cliente, tecnicoNome, tecnicoObj, data, tipoOperazione, tipoPres,
  noteSchedaIniziale, righe, saving,
  onModificaGriglia, onResetIntestazioni,
}: Props) {
  const printRef = useRef<HTMLDivElement>(null);
  const [ditta, setDitta] = useState<Ditta | null>(null);
  const [editTesti, setEditTesti] = useState(false);
  const [notaBene, setNotaBene] = useState(VERBALE_DEFAULTS.notaBene);
  const [dichiarazione, setDichiarazione] = useState(VERBALE_DEFAULTS.dichiarazione);
  const [noteScheda, setNoteScheda] = useState(noteSchedaIniziale);

  useEffect(() => { setNoteScheda(noteSchedaIniziale); }, [noteSchedaIniziale]);
  // Reset stato modal-local quando il dialog viene riaperto: evita "leakage" di
  // testi modificati tra una sessione/cliente e l'altro.
  useEffect(() => {
    if (open) {
      api.ditta.get().then(setDitta).catch(() => {});
      setEditTesti(false);
      setNotaBene(VERBALE_DEFAULTS.notaBene);
      setDichiarazione(VERBALE_DEFAULTS.dichiarazione);
      setNoteScheda(noteSchedaIniziale);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Costruisce una "scheda fittizia" che SchedaPrint sa renderizzare uguale
  // identica al PDF dello storico. id=0 → il badge mostrerà "BOZZA".
  const schedaFittizia: SchedaManutenzione = useMemo(() => {
    const opLabel = OPERAZIONI_EST.find(o => o.codice === tipoOperazione)?.label ?? "Controllo periodico";
    const norma = TIPI_PRESIDIO_INFO[tipoPres]?.norma ?? "UNI 9994-1:2024";
    const tipoNome = TIPI_PRESIDIO_INFO[tipoPres]?.nome ?? tipoPres;
    return {
      id: 0,
      clienteId: cliente?.id ?? "",
      clienteNome: cliente?.ragioneSociale ?? "",
      data,
      tecnico: tecnicoNome,
      tipoScheda: `Manutenzione semestrale — ${tipoNome}`,
      operazione: `${opLabel} (att. ${tipoOperazione})`,
      norma,
      noteScheda,
      testoDichiarazione: dichiarazione,
      testoNotaBene: notaBene,
      firmataDal: "",
      firmaClienteBase64: "",
      firmaClienteData: null,
      numeroInterventi: righe.length,
      createdAt: new Date().toISOString(),
    };
  }, [cliente, data, tecnicoNome, tipoOperazione, tipoPres, noteScheda, dichiarazione, notaBene, righe.length]);

  const interventiFittizi: InterventoSnap[] = useMemo(
    () => righe.map((r, idx) => rigaToInterventoSnap(r, idx, data)),
    [righe, data],
  );

  if (!open) return null;

  function resetIntestazioni() {
    setNotaBene(VERBALE_DEFAULTS.notaBene);
    setDichiarazione(VERBALE_DEFAULTS.dichiarazione);
    setNoteScheda("");
    onResetIntestazioni("");
  }

  function scaricaWord() {
    // L'innerHTML è il DOM appena renderizzato — riflette gli ULTIMI valori
    // di notaBene / dichiarazione / noteScheda modificati dall'utente.
    const html = printRef.current?.innerHTML ?? "";
    const filename = `Scheda-${tipoPres}-${cliente?.id ?? "cli"}-${data}.doc`;
    const { blob } = buildWordBlob(html, filename);
    downloadBlob(blob, filename);
  }

  function stampaPDF() {
    const html = printRef.current?.innerHTML ?? "";
    printHtmlInNewWindow(html, `Scheda ${tipoPres} ${cliente?.id ?? ""}`);
  }

  function confermaConTesti() {
    // Inviamo al parent i testi correnti, così vengono persistiti col record:
    // ristampando la scheda dallo storico, l'utente ritrova esattamente le sue
    // modifiche a NOTA BENE / DICHIARAZIONE / Note generali.
    return onConferma({ notaBene, dichiarazione, noteScheda });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2" data-testid="anteprima-modal">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-[1240px] h-full max-h-[95vh] flex flex-col">
        {/* TOOLBAR */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b bg-gray-50 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 h-9" onClick={confermaConTesti} disabled={saving} data-testid="btn-salva-registro">
              <Save className="w-4 h-4 mr-1.5" />
              {saving ? "Salvataggio..." : "💾 Salva nel registro"}
            </Button>
            <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800 h-9" onClick={scaricaWord} data-testid="btn-word-modal">
              <FileText className="w-4 h-4 mr-1.5" />📄 Scarica Word
            </Button>
            <Button size="sm" className="bg-amber-500 hover:bg-amber-600 h-9 text-white" onClick={() => setEditTesti(v => !v)} data-testid="btn-modifica">
              <Edit3 className="w-4 h-4 mr-1.5" />✏️ {editTesti ? "Termina modifica" : "Modifica testi"}
            </Button>
            <Button size="sm" variant="outline" className="h-9 border-gray-400" onClick={resetIntestazioni} data-testid="btn-reset">
              <RotateCcw className="w-4 h-4 mr-1.5" />🔄 Reset intestazioni
            </Button>
            <Button size="sm" className="bg-red-600 hover:bg-red-700 h-9" onClick={stampaPDF} data-testid="btn-pdf-modal">
              <FileDown className="w-4 h-4 mr-1.5" />📕 Scarica PDF
            </Button>
            <div className="w-px h-7 bg-gray-300 mx-1" />
            <Button size="sm" variant="ghost" className="h-9 text-gray-700" onClick={onModificaGriglia} data-testid="btn-back-griglia">
              ◀ Torna alla griglia
            </Button>
          </div>
          <Button size="icon" variant="ghost" onClick={onClose} className="h-9 w-9" data-testid="btn-close">
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* EDITOR TESTI (visibile solo in modalità Modifica testi).
            Le modifiche QUI scritte vengono propagate al PDF/Word (perché il
            componente di stampa è renderizzato a ogni cambio di stato e
            l'innerHTML viene letto al click) E al salvataggio nel DB. */}
        {editTesti && (
          <div className="px-3 py-2 border-b bg-amber-50 space-y-2 max-h-[40%] overflow-auto">
            <div>
              <label className="text-[11px] font-bold text-amber-900">📝 Note generali scheda</label>
              <textarea className="w-full border rounded p-1.5 text-xs mt-0.5" rows={2} value={noteScheda} onChange={e => setNoteScheda(e.target.value)} />
            </div>
            <div>
              <label className="text-[11px] font-bold text-amber-900">⚠ NOTA BENE — Limitazione responsabilità</label>
              <textarea className="w-full border rounded p-1.5 text-xs mt-0.5" rows={3} value={notaBene} onChange={e => setNotaBene(e.target.value)} />
            </div>
            <div>
              <label className="text-[11px] font-bold text-amber-900">📋 Dichiarazione D.M. 01/09/2021</label>
              <textarea className="w-full border rounded p-1.5 text-xs mt-0.5" rows={3} value={dichiarazione} onChange={e => setDichiarazione(e.target.value)} />
            </div>
          </div>
        )}

        {/* BODY — anteprima identica alla stampa.
            min-h-0 obbligatorio su flex child con overflow:auto. */}
        <div className="flex-1 min-h-0 overflow-auto bg-gray-100">
          <div ref={printRef} className="mx-auto my-3 shadow-md bg-white" style={{ width: "1100px", maxWidth: "100%", padding: "16px 20px", minHeight: 200 }}>
            {righe.length === 0 ? (
              <div className="text-center text-gray-500 py-12">
                <div className="text-4xl mb-2">📋</div>
                <div className="font-semibold text-gray-700">Nessun presidio selezionato</div>
                <div className="text-sm mt-1">Chiudi questa finestra, spunta i presidi nella griglia e riprova.</div>
              </div>
            ) : (
              <PrintErrorBoundary>
                <SchedaPrint
                  scheda={schedaFittizia}
                  interventi={interventiFittizi}
                  cliente={cliente}
                  ditta={ditta}
                  tecnico={tecnicoObj ?? null}
                />
              </PrintErrorBoundary>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="px-3 py-2 border-t text-[11px] text-muted-foreground bg-gray-50 flex items-center gap-2">
          <Printer className="w-3.5 h-3.5" />
          Suggerimento: <b>Word</b> per modifiche al volo · <b>PDF</b> per consegna firmata · <b>Salva nel registro</b> per archiviare e raccogliere la firma cliente.
        </div>
      </div>
    </div>
  );
}
