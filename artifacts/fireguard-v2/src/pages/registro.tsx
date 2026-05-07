import { useEffect, useMemo, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useLocation, useSearch } from "wouter";
import { Eye, FileText, FileDown, CheckCircle2, AlertTriangle, Calculator, History } from "lucide-react";
import { api, type Cliente, type Ditta, type Presidio, type Tecnico, type SchedaManutenzione, type InterventoSnap } from "@/lib/api";
import { calcolaProssimaScadenza, OPERAZIONI_EST, TIPI_PRESIDIO_INFO, type TipoOperazione } from "@/lib/normativa";
import AnteprimaSchedaDialog, { type RigaPreview } from "@/components/anteprima-scheda/AnteprimaSchedaDialog";
import { VERBALE_DEFAULTS, buildWordBlob, downloadBlob, printHtmlInNewWindow } from "@/components/anteprima-scheda/VerbaleScheda";
import SchedaPrint from "@/components/scheda-print/SchedaPrint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

const today = () => new Date().toISOString().slice(0, 10);

const TIPO_META: Record<string, { ic: string; bg: string; col: string }> = {
  EST: { ic: "🧯", bg: "#FDECEA", col: "#C0392B" },
  REI: { ic: "🚪", bg: "#FFF3CD", col: "#856404" },
  UES: { ic: "🚨", bg: "#E8F0FE", col: "#1A4F8A" },
  IDR: { ic: "🚿", bg: "#E7F6EC", col: "#1a7a3c" },
  NSP: { ic: "🌀", bg: "#E0F7FA", col: "#00838F" },
  EM:  { ic: "💡", bg: "#FFF9C4", col: "#9A6E00" },
  RIV: { ic: "💨", bg: "#F3E5F5", col: "#6A1B9A" },
};

// Stato Passato/Negativo/Non Esaminato (dall'originale)
const OPZ_PNE = ["P.", "N.", "N.E."];

interface RigaStato {
  presidio: Presidio;
  selezionato: boolean;
  // Anagrafica editabile
  ubicazione: string;
  agente: string;
  pesoKg: string;
  pesoTotaleKg: string;
  costruttore: string;
  annoProduzione: string;
  matricola: string;
  // Intervento
  esito: string;
  note: string;
  prossimaScadenza: string;
  // Override manuali per EST (se vuoti vengono calcolati automaticamente)
  revAnno: string;
  collAnno: string;
  vitaAnno: string;
  // REI specifici
  reiTipo: string;        // REI 60 / REI 120
  reiAnte: string;        // 1 / 2
  reiViteria: string;
  reiCerniere: string;
  reiOssidaz: string;
  reiVernice: string;
  reiMarcaCE: string;
  reiChiudiporta: string;
  reiCoordChius: string;
  reiGioco: string;       // mm
  reiGuarTerm: string;
  reiGuarBatt: string;
  reiDinLib: string;      // Newton
  reiDinPr: string;       // Newton
  reiScrocchi: string;
  reiIntegrita: string;
  reiManutenz: string;
  // UES specifici
  uesDispositivo: string;
  uesTipo: string;        // Antipanico / Emergenza
  uesAnte: string;
  uesViteria: string;
  uesCerniere: string;
  uesOssidaz: string;
  uesVernice: string;
  uesMarcaCE: string;
  uesIntegrita: string;
  uesDinLib: string;
  uesDinPr: string;
  uesScrocchi: string;
  uesBarraLun: string;    // ≥60% (P./N.)
  uesBarraAlt: string;    // mm
  uesManutenz: string;
}

function presidioToRiga(p: Presidio, dataInt: string, op: TipoOperazione): RigaStato {
  return {
    presidio: p,
    selezionato: true,
    ubicazione: p.ubicazione || "",
    agente: p.agenteEstinguente || "",
    pesoKg: p.pesoKg || "",
    pesoTotaleKg: p.pesoTotaleKg || "",
    costruttore: p.costruttore || "",
    annoProduzione: p.annoProduzione != null ? String(p.annoProduzione) : "",
    matricola: p.matricola || "",
    esito: "ok",
    note: "",
    prossimaScadenza: calcolaProssimaScadenza(dataInt, p.tipo, op),
    revAnno: "",
    collAnno: "",
    vitaAnno: "",
    reiTipo: "REI 120", reiAnte: "1",
    reiViteria: "P.", reiCerniere: "P.", reiOssidaz: "P.", reiVernice: "P.",
    reiMarcaCE: "P.", reiChiudiporta: "P.", reiCoordChius: "P.",
    reiGioco: "", reiGuarTerm: "P.", reiGuarBatt: "P.",
    reiDinLib: "", reiDinPr: "", reiScrocchi: "P.", reiIntegrita: "P.",
    reiManutenz: "NESSUNA",
    uesDispositivo: "Maniglione", uesTipo: "Antipanico", uesAnte: "1",
    uesViteria: "P.", uesCerniere: "P.", uesOssidaz: "P.", uesVernice: "P.",
    uesMarcaCE: "P.", uesIntegrita: "P.",
    uesDinLib: "", uesDinPr: "", uesScrocchi: "P.",
    uesBarraLun: "P.", uesBarraAlt: "",
    uesManutenz: "NESSUNA",
  };
}

function buildNoteTecniche(r: RigaStato, tipo: string): string {
  const baseNote = r.note?.trim() || "";
  if (tipo === "REI") {
    const tech = `[REI ${r.reiTipo} • Ante ${r.reiAnte} | Vit:${r.reiViteria} Cern:${r.reiCerniere} Oss:${r.reiOssidaz} Vern:${r.reiVernice} CE:${r.reiMarcaCE} Chiud:${r.reiChiudiporta} Coord:${r.reiCoordChius} Gioco:${r.reiGioco || "-"}mm GuTerm:${r.reiGuarTerm} GuBatt:${r.reiGuarBatt} DinLib:${r.reiDinLib || "-"}N DinPr:${r.reiDinPr || "-"}N Scro:${r.reiScrocchi} Int:${r.reiIntegrita} Manut:${r.reiManutenz}]`;
    return baseNote ? `${baseNote} ${tech}` : tech;
  }
  if (tipo === "UES") {
    const tech = `[${r.uesDispositivo} ${r.uesTipo} • Ante ${r.uesAnte} | Vit:${r.uesViteria} Cern:${r.uesCerniere} Oss:${r.uesOssidaz} Vern:${r.uesVernice} CE:${r.uesMarcaCE} Int:${r.uesIntegrita} DinLib:${r.uesDinLib || "-"}N DinPr:${r.uesDinPr || "-"}N Scro:${r.uesScrocchi} BarraLun≥60%:${r.uesBarraLun} AltBarra:${r.uesBarraAlt || "-"}mm Manut:${r.uesManutenz}]`;
    return baseNote ? `${baseNote} ${tech}` : tech;
  }
  return baseNote;
}

function PNESelect({ value, onChange, testid }: { value: string; onChange: (v: string) => void; testid?: string }) {
  return (
    <select
      className="w-full h-7 rounded-md border border-input bg-background px-1 text-[11px] font-bold text-center"
      style={{ background: value === "P." ? "#e7f6ec" : value === "N." ? "#fdecea" : "#fff" }}
      value={value}
      onChange={e => onChange(e.target.value)}
      data-testid={testid}
    >
      {OPZ_PNE.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

export default function RegistroPage() {
  const [, setLocation] = useLocation();
  const searchStr = useSearch();
  const params = new URLSearchParams(searchStr);
  const { toast } = useToast();

  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [tecnici, setTecnici] = useState<Tecnico[]>([]);
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [ditta, setDitta]     = useState<Ditta | null>(null);

  const [clienteId, setClienteId]   = useState(params.get("clienteId") || "");
  const [tipoPres, setTipoPres]     = useState<string>("EST");
  const [data, setData]             = useState(today());
  const [tipoOperazione, setTipoOperazione] = useState<TipoOperazione>("4.5");
  const [tecnico, setTecnico]       = useState("");
  const [noteScheda, setNoteScheda] = useState("");

  const [righe, setRighe]   = useState<Record<number, RigaStato>>({});
  const [saving, setSaving] = useState(false);

  const [bulkKg, setBulkKg]       = useState("");
  const [bulkKgTot, setBulkKgTot] = useState("");

  useEffect(() => {
    api.clienti.list().then(setClienti).catch(() => {});
    api.tecnici.list().then(t => {
      const attivi = t.filter(x => x.attivo);
      setTecnici(attivi);
      if (attivi.length > 0) setTecnico(attivi[0].nome);
    }).catch(() => {});
    api.ditta.get().then(setDitta).catch(() => {});
  }, []);

  useEffect(() => {
    if (!clienteId) { setPresidi([]); setRighe({}); return; }
    api.clienti.presidi(clienteId).then(ps => {
      setPresidi(ps);
      const map: Record<number, RigaStato> = {};
      ps.forEach(p => { map[p.id] = presidioToRiga(p, data, tipoOperazione); });
      setRighe(map);
    }).catch(() => { setPresidi([]); setRighe({}); });
  }, [clienteId]);

  const tipiDisponibili = useMemo(() => {
    const counts: Record<string, number> = {};
    presidi.forEach(p => { counts[p.tipo] = (counts[p.tipo] || 0) + 1; });
    return counts;
  }, [presidi]);

  useEffect(() => {
    const tipiKeys = Object.keys(tipiDisponibili);
    if (tipiKeys.length > 0 && !tipiDisponibili[tipoPres]) setTipoPres(tipiKeys[0]);
  }, [tipiDisponibili, tipoPres]);

  const presidiVisibili = useMemo(
    () => presidi.filter(p => p.tipo === tipoPres),
    [presidi, tipoPres],
  );

  function ricalcolaScadenze() {
    setRighe(prev => {
      const next = { ...prev };
      for (const id in next) {
        const r = next[id];
        next[id] = { ...r, prossimaScadenza: calcolaProssimaScadenza(data, r.presidio.tipo, tipoOperazione) };
      }
      return next;
    });
    toast({ title: "Scadenze ricalcolate", description: `Operazione ${tipoOperazione}` });
  }

  // Auto-ricalcolo prossima scadenza quando cambia data intervento o tipo operazione
  useEffect(() => {
    setRighe(prev => {
      const next = { ...prev };
      let changed = false;
      for (const id in next) {
        const r = next[id];
        const nuova = calcolaProssimaScadenza(data, r.presidio.tipo, tipoOperazione);
        if (nuova !== r.prossimaScadenza) {
          next[id] = { ...r, prossimaScadenza: nuova };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, tipoOperazione]);

  function patchRiga(id: number, patch: Partial<RigaStato>) {
    setRighe(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  function setEsitoTutti(es: string) {
    setRighe(prev => {
      const next = { ...prev };
      presidiVisibili.forEach(p => {
        if (next[p.id]?.selezionato) next[p.id] = { ...next[p.id], esito: es };
      });
      return next;
    });
    toast({ title: `Esito impostato per ${presidiVisibili.length} presidi`, description: es === "ok" ? "Tutti CONFORMI" : "Tutti ANOMALIA" });
  }

  function setPNETutti(field: keyof RigaStato, val: string) {
    setRighe(prev => {
      const next = { ...prev };
      presidiVisibili.forEach(p => {
        if (next[p.id]?.selezionato) next[p.id] = { ...next[p.id], [field]: val };
      });
      return next;
    });
  }

  // Per "Tutti CONFORMI" sui tipi REI/UES: oltre all'esito, imposta tutti i P./N./N.E. a "P."
  function bulkConformi() {
    setRighe(prev => {
      const next = { ...prev };
      presidiVisibili.forEach(p => {
        if (!next[p.id]?.selezionato) return;
        const r = { ...next[p.id], esito: "ok" };
        if (tipoPres === "REI") {
          r.reiViteria = r.reiCerniere = r.reiOssidaz = r.reiVernice = r.reiMarcaCE = "P.";
          r.reiChiudiporta = r.reiCoordChius = r.reiGuarTerm = r.reiGuarBatt = "P.";
          r.reiScrocchi = r.reiIntegrita = "P.";
        } else if (tipoPres === "UES") {
          r.uesViteria = r.uesCerniere = r.uesOssidaz = r.uesVernice = r.uesMarcaCE = "P.";
          r.uesIntegrita = r.uesScrocchi = r.uesBarraLun = "P.";
        }
        next[p.id] = r;
      });
      return next;
    });
    toast({ title: `✅ Tutti CONFORMI`, description: `${presidiVisibili.length} ${TIPI_PRESIDIO_INFO[tipoPres]?.nome ?? tipoPres}` });
  }

  function bulkAnomalia() {
    setRighe(prev => {
      const next = { ...prev };
      presidiVisibili.forEach(p => {
        if (next[p.id]?.selezionato) next[p.id] = { ...next[p.id], esito: "anom" };
      });
      return next;
    });
    toast({ title: `⚠️ Tutti ANOMALIA`, description: `${presidiVisibili.length} ${TIPI_PRESIDIO_INFO[tipoPres]?.nome ?? tipoPres}` });
  }

  function applicaKgBulk() {
    if (!bulkKg && !bulkKgTot) {
      toast({ title: "Inserisci almeno un valore Kg", variant: "destructive" });
      return;
    }
    setRighe(prev => {
      const next = { ...prev };
      presidiVisibili.forEach(p => {
        if (next[p.id]?.selezionato) {
          next[p.id] = {
            ...next[p.id],
            pesoKg:       bulkKg    || next[p.id].pesoKg,
            pesoTotaleKg: bulkKgTot || next[p.id].pesoTotaleKg,
          };
        }
      });
      return next;
    });
    toast({ title: "Kg applicati a tutti i presidi selezionati" });
  }

  // ────────── Anteprima professionale (modal) ──────────
  const [anteprimaOpen, setAnteprimaOpen] = useState(false);

  // Costruisce HTML SchedaPrint sincronicamente per export Word/PDF diretti
  // (senza passare dall'anteprima). Usa i testi di default del registro.
  function buildSchedaPrintHtml(testi?: { notaBene?: string; dichiarazione?: string; noteScheda?: string }): string {
    const opLabel = OPERAZIONI_EST.find(o => o.codice === tipoOperazione)?.label ?? "Controllo periodico";
    const norma = TIPI_PRESIDIO_INFO[tipoPres]?.norma ?? "UNI 9994-1";
    const tipoSchedaLabel = `Manutenzione semestrale — ${TIPI_PRESIDIO_INFO[tipoPres]?.nome ?? tipoPres}`;
    const schedaFittizia: SchedaManutenzione = {
      id: 0,
      clienteId: clienteId || "",
      clienteNome: cliente?.ragioneSociale ?? "",
      data,
      tecnico,
      tipoScheda: tipoSchedaLabel,
      operazione: `${opLabel} (att. ${tipoOperazione})`,
      norma,
      noteScheda: testi?.noteScheda ?? noteScheda,
      testoDichiarazione: testi?.dichiarazione ?? VERBALE_DEFAULTS.dichiarazione,
      testoNotaBene: testi?.notaBene ?? VERBALE_DEFAULTS.notaBene,
      firmataDal: "",
      firmaClienteBase64: "",
      firmaClienteData: null,
      numeroInterventi: righeAnteprima.length,
      createdAt: new Date().toISOString(),
    };
    const interventiFittizi: InterventoSnap[] = righeAnteprima.map((r, idx) => {
      const annoProd = r.annoProduzione?.trim() ? Number(r.annoProduzione.trim()) : null;
      const rev = r.revAnno?.trim() || (annoProd ? String(annoProd + 5) : "");
      const col = r.collAnno?.trim() || (annoProd ? String(annoProd + 10) : "");
      const vita = r.vitaAnno?.trim() || (annoProd ? String(annoProd + 18) : "");
      return {
        id: -(idx + 1),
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
        createdAt: data,
      };
    });
    return renderToStaticMarkup(
      <SchedaPrint
        scheda={schedaFittizia}
        interventi={interventiFittizi}
        cliente={cliente ?? null}
        ditta={ditta}
        tecnico={tecnicoObj}
      />
    );
  }

  function scaricaWordDiretto() {
    if (totSelezionati === 0) {
      toast({ title: "Nessun presidio selezionato", description: "Seleziona almeno un presidio per generare il Word.", variant: "destructive" });
      return;
    }
    const html = buildSchedaPrintHtml();
    const filename = `Scheda-${tipoPres}-${clienteId || "cli"}-${data}.doc`;
    const { blob } = buildWordBlob(html, filename);
    downloadBlob(blob, filename);
    toast({ title: "Word generato", description: `File ${filename} scaricato. Lascialo sul posto firmato dal cliente.` });
  }

  function stampaPdfDiretto() {
    if (totSelezionati === 0) {
      toast({ title: "Nessun presidio selezionato", description: "Seleziona almeno un presidio per generare il PDF.", variant: "destructive" });
      return;
    }
    const html = buildSchedaPrintHtml();
    printHtmlInNewWindow(html, `Scheda ${tipoPres} ${clienteId}`);
  }

  function apriAnteprima() {
    if (!clienteId) { toast({ title: "Seleziona un cliente", variant: "destructive" }); return; }
    if (!tecnico)   { toast({ title: "Seleziona un tecnico", variant: "destructive" }); return; }
    const righeSalv = presidiVisibili.filter(p => righe[p.id]?.selezionato).map(p => righe[p.id]);
    if (righeSalv.length === 0) {
      toast({ title: "Nessun presidio selezionato", variant: "destructive" });
      return;
    }
    setAnteprimaOpen(true);
  }

  async function salvaScheda(testi?: { notaBene: string; dichiarazione: string; noteScheda: string }) {
    if (!clienteId) { toast({ title: "Seleziona un cliente", variant: "destructive" }); return; }
    if (!tecnico)   { toast({ title: "Seleziona un tecnico", variant: "destructive" }); return; }

    const righeSalv = presidiVisibili.filter(p => righe[p.id]?.selezionato).map(p => righe[p.id]);
    if (righeSalv.length === 0) {
      toast({ title: "Nessun presidio selezionato", variant: "destructive" });
      return;
    }

    const tipoSchedaLabel = `Manutenzione semestrale — ${TIPI_PRESIDIO_INFO[tipoPres]?.nome ?? tipoPres}`;

    // ── Anti-duplicato: cerca una scheda con stesso cliente+data+tipo. Se esiste,
    // chiediamo conferma esplicita all'utente per evitare doppioni accidentali.
    try {
      const tutte = await api.schede.list();
      const esistente = tutte.find(s =>
        s.clienteId === clienteId &&
        (s.data || "").slice(0, 10) === data &&
        (s.tipoScheda || "").trim().toLowerCase() === tipoSchedaLabel.trim().toLowerCase()
      );
      if (esistente) {
        const ok = window.confirm(
          `Esiste già una scheda dello stesso tipo per questo cliente del ${data}.\n\n` +
          `Tipo: ${esistente.tipoScheda}\nTecnico: ${esistente.tecnico}\n\n` +
          `Vuoi salvarla comunque come scheda aggiuntiva? (Annulla per non salvare)`
        );
        if (!ok) return;
      }
    } catch {
      // se la lista fallisce, non blocchiamo il salvataggio
    }

    setSaving(true);
    try {
      const updates: Promise<unknown>[] = [];
      for (const r of righeSalv) {
        const p = r.presidio;
        const patch: Partial<Presidio> = {};
        if (r.ubicazione !== (p.ubicazione || ""))     patch.ubicazione = r.ubicazione;
        if (r.agente !== (p.agenteEstinguente || ""))  patch.agenteEstinguente = r.agente;
        if (r.pesoKg !== (p.pesoKg || ""))             patch.pesoKg = r.pesoKg;
        if (r.pesoTotaleKg !== (p.pesoTotaleKg || "")) patch.pesoTotaleKg = r.pesoTotaleKg;
        if (r.costruttore !== (p.costruttore || ""))   patch.costruttore = r.costruttore;
        if (r.matricola !== (p.matricola || ""))       patch.matricola = r.matricola;
        const annoNum = r.annoProduzione ? Number(r.annoProduzione) : null;
        if (annoNum !== p.annoProduzione)              patch.annoProduzione = annoNum;
        if (r.prossimaScadenza)                        patch.prossimaScadenza = r.prossimaScadenza;
        // Persistiamo sui presidi gli OVERRIDE manuali rev/coll/vita (solo EST):
        // così il VerbaleScheda dello storico mostra esattamente i valori scelti
        // dall'utente nel registro (lo snapshot della scheda li riprende da qui).
        if (tipoPres === "EST") {
          const revN = r.revAnno?.trim() ? Number(r.revAnno.trim()) : null;
          if (revN !== p.annoRevisione) patch.annoRevisione = revN;
          const colN = r.collAnno?.trim() ? Number(r.collAnno.trim()) : null;
          if (colN !== p.annoCollaudo) patch.annoCollaudo = colN;
          const vitN = r.vitaAnno?.trim() ? Number(r.vitaAnno.trim()) : null;
          if (vitN !== p.annoVitaFine) patch.annoVitaFine = vitN;
        }
        patch.ultimaVerifica = data;
        if (Object.keys(patch).length > 0) {
          updates.push(api.presidi.update(p.id, patch).catch(() => null));
        }
      }
      await Promise.all(updates);

      const opLabel = OPERAZIONI_EST.find(o => o.codice === tipoOperazione)?.label ?? "Controllo periodico";
      const norma = TIPI_PRESIDIO_INFO[tipoPres]?.norma ?? "UNI 9994-1";
      const created = await api.schede.create({
        clienteId, data, tecnico,
        tipoScheda:  tipoSchedaLabel,
        operazione:  `${opLabel} (att. ${tipoOperazione})`,
        norma,
        // Persistiamo i testi MODIFICATI dall'utente in anteprima — così quando
        // ristampa la scheda dallo storico ritrova esattamente le sue note,
        // dichiarazione e nota bene personalizzate (NON i valori di default).
        noteScheda:         testi?.noteScheda    ?? noteScheda,
        testoNotaBene:      testi?.notaBene      ?? VERBALE_DEFAULTS.notaBene,
        testoDichiarazione: testi?.dichiarazione ?? VERBALE_DEFAULTS.dichiarazione,
        interventi: righeSalv.map(r => ({
          presidioId: r.presidio.id,
          esito: r.esito,
          note: buildNoteTecniche(r, tipoPres),
          prossimaScadenza: r.prossimaScadenza || null,
        })),
      });

      toast({ title: "Scheda salvata", description: `${righeSalv.length} interventi registrati` });
      setAnteprimaOpen(false);
      setLocation(`/schede/${created.scheda.id}`);
    } catch (err) {
      toast({ title: "Errore nel salvataggio", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  const righeAnteprima: RigaPreview[] = useMemo(
    () => presidiVisibili.filter(p => righe[p.id]?.selezionato).map(p => {
      const r = righe[p.id];
      return {
        presidio: r.presidio,
        ubicazione: r.ubicazione,
        agente: r.agente,
        pesoKg: r.pesoKg,
        pesoTotaleKg: r.pesoTotaleKg,
        costruttore: r.costruttore,
        annoProduzione: r.annoProduzione,
        matricola: r.matricola,
        esito: r.esito,
        note: r.note,
        prossimaScadenza: r.prossimaScadenza,
        revAnno: r.revAnno,
        collAnno: r.collAnno,
        vitaAnno: r.vitaAnno,
      };
    }),
    [presidiVisibili, righe],
  );
  const tecnicoObj = useMemo(() => tecnici.find(t => t.nome === tecnico) ?? null, [tecnici, tecnico]);

  const cliente = clienti.find(c => c.id === clienteId);
  const totSelezionati = presidiVisibili.filter(p => righe[p.id]?.selezionato).length;
  const minWidth = tipoPres === "EST" ? 1750 : tipoPres === "REI" ? 2200 : tipoPres === "UES" ? 2000 : 1100;

  return (
    <div className="p-4 md:p-6 max-w-[1700px] mx-auto" data-testid="page-registro">
      <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-red-100 text-red-700">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold leading-tight">Registro Antincendio — Modulo operativo</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Compila la griglia dei presidi per cliente · checklist tecnica · salva il verbale
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setLocation("/storico")} data-testid="link-storico">
          <History className="w-4 h-4 mr-1.5" />Storico interventi
        </Button>
      </div>

      {/* HEADER FORM */}
      <Card className="mb-3 border-t-4 border-t-red-600">
        <CardContent className="p-3 grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="space-y-1 md:col-span-2">
            <Label className="text-xs">👥 Cliente *</Label>
            <select
              className="w-full h-10 rounded-md border border-input bg-background px-2 text-sm font-semibold text-blue-700"
              value={clienteId}
              onChange={e => setClienteId(e.target.value)}
              data-testid="select-cliente"
            >
              <option value="">— Seleziona cliente —</option>
              {clienti.map(c => <option key={c.id} value={c.id}>{c.id} — {c.ragioneSociale}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">📅 Data intervento *</Label>
            <Input type="date" className="h-10" value={data} onChange={e => setData(e.target.value)} data-testid="input-data" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">⚙️ Tipo operazione</Label>
            <select
              className="w-full h-10 rounded-md border border-input bg-background px-2 text-xs"
              value={tipoOperazione}
              onChange={e => setTipoOperazione(e.target.value as TipoOperazione)}
              data-testid="select-operazione"
            >
              {OPERAZIONI_EST.map(o => (
                <option key={o.codice} value={o.codice}>
                  att. {o.codice} — {o.label} ({o.periodicitaMesi >= 12 ? `${o.periodicitaMesi / 12}a` : `${o.periodicitaMesi}m`})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">👷 Tecnico esecutore *</Label>
            <select
              className="w-full h-10 rounded-md border border-input bg-background px-2 text-sm"
              value={tecnico}
              onChange={e => setTecnico(e.target.value)}
              data-testid="select-tecnico"
            >
              <option value="">— Seleziona —</option>
              {tecnici.map(t => <option key={t.id} value={t.nome}>{t.nome}</option>)}
            </select>
          </div>
          <div className="space-y-1 md:col-span-5">
            <Label className="text-xs">📝 Note generali scheda</Label>
            <textarea
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm resize-none"
              rows={2}
              placeholder="Note generali da riportare in calce alla scheda..."
              value={noteScheda}
              onChange={e => setNoteScheda(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {!clienteId ? (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="w-12 h-12 mx-auto opacity-30 mb-3" />
          <p className="font-medium">Seleziona un cliente per visualizzare la griglia dei presidi</p>
        </div>
      ) : presidi.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <p>Il cliente <b>{cliente?.ragioneSociale}</b> non ha ancora presidi registrati.</p>
        </div>
      ) : (
        <>
          {/* Bulk actions */}
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <div className="text-sm font-semibold">
              📋 Presidi di <span className="text-red-700">{cliente?.ragioneSociale}</span>
              {" — "}<span className="text-blue-700">{presidiVisibili.length} {TIPI_PRESIDIO_INFO[tipoPres]?.nome ?? tipoPres}</span>
            </div>
            <div className="flex gap-1.5 flex-wrap items-center">
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 h-8 text-xs" onClick={bulkConformi} data-testid="button-tutti-conformi">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />Tutti CONFORMI
              </Button>
              <Button size="sm" className="bg-amber-500 hover:bg-amber-600 h-8 text-xs" onClick={bulkAnomalia} data-testid="button-tutti-anomalia">
                <AlertTriangle className="w-3.5 h-3.5 mr-1" />Tutti ANOMALIA
              </Button>
              {tipoPres === "EST" && (
                <div className="flex items-center gap-1 bg-blue-50 border border-blue-200 rounded-md px-2 py-1">
                  <span className="text-[11px] font-semibold text-blue-900">Kg:</span>
                  <Input type="number" placeholder="6" min="0" step="0.5" className="h-7 w-14 text-xs px-1" value={bulkKg} onChange={e => setBulkKg(e.target.value)} />
                  <span className="text-[11px] font-semibold text-blue-900">KgTot:</span>
                  <Input type="number" placeholder="9.5" min="0" step="0.5" className="h-7 w-16 text-xs px-1" value={bulkKgTot} onChange={e => setBulkKgTot(e.target.value)} />
                  <Button size="sm" className="h-7 text-[11px] px-2" onClick={applicaKgBulk}>Applica ▶</Button>
                </div>
              )}
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={ricalcolaScadenze}>
                <Calculator className="w-3.5 h-3.5 mr-1" />Ricalcola scadenze
              </Button>
            </div>
          </div>

          {/* Tab tipi presidio */}
          <div className="flex gap-1.5 flex-wrap mb-3">
            {Object.keys(tipiDisponibili).sort().map(t => {
              const info = TIPI_PRESIDIO_INFO[t];
              const meta = TIPO_META[t] ?? { ic: "📋", bg: "#f5f5f5", col: "#555" };
              const active = t === tipoPres;
              return (
                <button
                  key={t}
                  onClick={() => setTipoPres(t)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold border-2 transition"
                  style={{
                    borderColor: active ? meta.col : "#ddd",
                    background:  active ? meta.bg  : "#f5f5f5",
                    color:       active ? meta.col : "#555",
                    outline:     active ? "2px solid #1A4F8A" : undefined,
                  }}
                  data-testid={`tab-tipo-${t}`}
                >
                  {meta.ic} {info?.nome ?? t} ({tipiDisponibili[t]})
                </button>
              );
            })}
          </div>

          {/* Suggerimento P./N./N.E. */}
          {(tipoPres === "REI" || tipoPres === "UES") && (
            <div className="mb-2 text-[11px] bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-block">
              <b>Legenda checklist:</b> <span className="font-bold text-emerald-700">P.</span> = Passato (conforme) ·
              <span className="font-bold text-red-700"> N.</span> = Negativo (anomalia) ·
              <span className="font-bold text-gray-700"> N.E.</span> = Non Esaminato
            </div>
          )}

          {/* TABELLA */}
          <div className="border rounded-md overflow-x-auto">
            <table className="w-full text-[11px]" style={{ minWidth }}>
              <thead className="bg-muted sticky top-0">
                <tr className="text-left">
                  <th className="p-2 border-b w-8">
                    <input
                      type="checkbox"
                      checked={presidiVisibili.length > 0 && presidiVisibili.every(p => righe[p.id]?.selezionato)}
                      onChange={e => {
                        const v = e.target.checked;
                        setRighe(prev => {
                          const next = { ...prev };
                          presidiVisibili.forEach(p => { if (next[p.id]) next[p.id] = { ...next[p.id], selezionato: v }; });
                          return next;
                        });
                      }}
                    />
                  </th>
                  <th className="p-2 border-b w-10">N°</th>
                  <th className="p-2 border-b w-20">Codice</th>
                  <th className="p-2 border-b">Ubicazione</th>

                  {tipoPres === "EST" && <>
                    <th className="p-2 border-b w-20">Agente</th>
                    <th className="p-2 border-b w-12">Kg</th>
                    <th className="p-2 border-b w-14">KgTot</th>
                    <th className="p-2 border-b w-24">Costruttore</th>
                    <th className="p-2 border-b w-20">Anno</th>
                    <th className="p-2 border-b w-20">Matricola</th>
                    <th className="p-2 border-b w-16" title="Anno revisione (auto: anno+5). Modificabile.">Rev.</th>
                    <th className="p-2 border-b w-16" title="Anno collaudo (auto: anno+10). Modificabile.">Coll.</th>
                    <th className="p-2 border-b w-16" title="Anno fine vita (auto: anno+18). Modificabile.">Vita</th>
                  </>}

                  {tipoPres === "REI" && <>
                    <th className="p-2 border-b w-20">Tipo REI</th>
                    <th className="p-2 border-b w-12">Ante</th>
                    <th className="p-2 border-b w-20">Costr.</th>
                    <th className="p-2 border-b w-20">Anno</th>
                    <th className="p-2 border-b w-20">Matricola</th>
                    <th className="p-2 border-b w-14">Viteria</th>
                    <th className="p-2 border-b w-14">Cerniere</th>
                    <th className="p-2 border-b w-14">Ossidaz.</th>
                    <th className="p-2 border-b w-14">Vernice</th>
                    <th className="p-2 border-b w-14">Marc.CE</th>
                    <th className="p-2 border-b w-14">Chiud.</th>
                    <th className="p-2 border-b w-14">Coord.</th>
                    <th className="p-2 border-b w-14">Gioco</th>
                    <th className="p-2 border-b w-14">G.Term</th>
                    <th className="p-2 border-b w-14">G.Batt</th>
                    <th className="p-2 border-b w-14">Din.Lib</th>
                    <th className="p-2 border-b w-14">Din.Pr</th>
                    <th className="p-2 border-b w-14">Scrocc.</th>
                    <th className="p-2 border-b w-14">Integr.</th>
                  </>}

                  {tipoPres === "UES" && <>
                    <th className="p-2 border-b w-24">Dispositivo</th>
                    <th className="p-2 border-b w-20">Tipo</th>
                    <th className="p-2 border-b w-12">Ante</th>
                    <th className="p-2 border-b w-20">Costr.</th>
                    <th className="p-2 border-b w-20">Anno</th>
                    <th className="p-2 border-b w-20">Matricola</th>
                    <th className="p-2 border-b w-14">Viteria</th>
                    <th className="p-2 border-b w-14">Cerniere</th>
                    <th className="p-2 border-b w-14">Ossid.</th>
                    <th className="p-2 border-b w-14">Vernice</th>
                    <th className="p-2 border-b w-14">Marc.CE</th>
                    <th className="p-2 border-b w-14">Integr.</th>
                    <th className="p-2 border-b w-14">Din.Lib</th>
                    <th className="p-2 border-b w-14">Din.Pr</th>
                    <th className="p-2 border-b w-14">Scrocc.</th>
                    <th className="p-2 border-b w-14">Lun≥60%</th>
                    <th className="p-2 border-b w-14">Alt.mm</th>
                  </>}

                  {(tipoPres === "IDR" || tipoPres === "NSP") && <>
                    <th className="p-2 border-b w-14">Lung.m</th>
                    <th className="p-2 border-b w-14">Diam.mm</th>
                    <th className="p-2 border-b w-20">Costr.</th>
                    <th className="p-2 border-b w-20">Anno</th>
                    <th className="p-2 border-b w-20">Matricola</th>
                  </>}

                  {!["EST", "REI", "UES", "IDR", "NSP"].includes(tipoPres) && (
                    <th className="p-2 border-b w-24">Matricola</th>
                  )}

                  <th className="p-2 border-b w-24">Prox. scad.</th>
                  <th className="p-2 border-b w-28">Esito</th>
                  <th className="p-2 border-b">Anomalie / Note</th>
                </tr>
              </thead>
              <tbody>
                {presidiVisibili.map((p, idx) => {
                  const r = righe[p.id];
                  if (!r) return null;
                  const esitoBg =
                    r.esito === "ok"   ? "#e7f6ec" :
                    r.esito === "anom" ? "#fff3cd" :
                    r.esito === "nc"   ? "#fdecea" :
                    "transparent";
                  return (
                    <tr key={p.id} className="border-b hover:bg-accent/20" data-testid={`row-presidio-${p.id}`}>
                      <td className="p-1.5 align-middle">
                        <input type="checkbox" checked={r.selezionato} onChange={e => patchRiga(p.id, { selezionato: e.target.checked })} />
                      </td>
                      <td className="p-1.5 align-middle text-center font-bold">{idx + 1}</td>
                      <td className="p-1.5 align-middle font-mono font-semibold">{p.codice}</td>
                      <td className="p-1.5">
                        <Input className="h-7 text-[11px] px-1.5" value={r.ubicazione} onChange={e => patchRiga(p.id, { ubicazione: e.target.value })} />
                      </td>

                      {/* EST */}
                      {tipoPres === "EST" && (() => {
                        const annoNum = Number(r.annoProduzione);
                        const annoOk = Number.isFinite(annoNum) && annoNum > 1900;
                        const oggi = new Date().getFullYear();
                        const revAuto  = annoOk ? String(annoNum + (Math.floor((oggi - annoNum) / 5)  + 1) * 5)  : "";
                        const collAuto = annoOk ? String(annoNum + (Math.floor((oggi - annoNum) / 10) + 1) * 10) : "";
                        const vitaAuto = annoOk ? String(annoNum + 18) : "";
                        return <>
                          <td className="p-1.5"><Input className="h-7 text-[11px] px-1.5" value={r.agente} onChange={e => patchRiga(p.id, { agente: e.target.value })} /></td>
                          <td className="p-1.5"><Input type="number" step="0.5" className="h-7 text-[11px] px-1 text-center" value={r.pesoKg} onChange={e => patchRiga(p.id, { pesoKg: e.target.value })} /></td>
                          <td className="p-1.5"><Input type="number" step="0.5" className="h-7 text-[11px] px-1 text-center" value={r.pesoTotaleKg} onChange={e => patchRiga(p.id, { pesoTotaleKg: e.target.value })} /></td>
                          <td className="p-1.5"><Input className="h-7 text-[11px] px-1.5" value={r.costruttore} onChange={e => patchRiga(p.id, { costruttore: e.target.value })} /></td>
                          <td className="p-1.5"><Input type="number" min="1960" max="2099" className="h-7 text-[11px] px-1.5 text-center w-[70px]" value={r.annoProduzione} onChange={e => patchRiga(p.id, { annoProduzione: e.target.value })} /></td>
                          <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.matricola} onChange={e => patchRiga(p.id, { matricola: e.target.value })} /></td>
                          <td className="p-1.5"><Input type="number" min="1960" max="2099" placeholder={revAuto}  title="Anno revisione (auto: anno+5)"  className="h-7 text-[11px] px-1 text-center" value={r.revAnno}  onChange={e => patchRiga(p.id, { revAnno:  e.target.value })} /></td>
                          <td className="p-1.5"><Input type="number" min="1960" max="2099" placeholder={collAuto} title="Anno collaudo (auto: anno+10)" className="h-7 text-[11px] px-1 text-center" value={r.collAnno} onChange={e => patchRiga(p.id, { collAnno: e.target.value })} /></td>
                          <td className="p-1.5"><Input type="number" min="1960" max="2099" placeholder={vitaAuto} title="Anno fine vita (auto: anno+18)" className="h-7 text-[11px] px-1 text-center" value={r.vitaAnno} onChange={e => patchRiga(p.id, { vitaAnno: e.target.value })} /></td>
                        </>;
                      })()}

                      {/* REI */}
                      {tipoPres === "REI" && <>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.reiTipo} onChange={e => patchRiga(p.id, { reiTipo: e.target.value })} /></td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.reiAnte} onChange={e => patchRiga(p.id, { reiAnte: e.target.value })} /></td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1.5" value={r.costruttore} onChange={e => patchRiga(p.id, { costruttore: e.target.value })} /></td>
                        <td className="p-1.5"><Input type="number" min="1960" max="2099" className="h-7 text-[11px] px-1.5 text-center w-[70px]" value={r.annoProduzione} onChange={e => patchRiga(p.id, { annoProduzione: e.target.value })} /></td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.matricola} onChange={e => patchRiga(p.id, { matricola: e.target.value })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiViteria}      onChange={v => patchRiga(p.id, { reiViteria: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiCerniere}     onChange={v => patchRiga(p.id, { reiCerniere: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiOssidaz}      onChange={v => patchRiga(p.id, { reiOssidaz: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiVernice}      onChange={v => patchRiga(p.id, { reiVernice: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiMarcaCE}      onChange={v => patchRiga(p.id, { reiMarcaCE: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiChiudiporta}  onChange={v => patchRiga(p.id, { reiChiudiporta: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiCoordChius}   onChange={v => patchRiga(p.id, { reiCoordChius: v })} /></td>
                        <td className="p-1.5"><Input placeholder="3÷6mm" className="h-7 text-[11px] px-1 text-center" value={r.reiGioco} onChange={e => patchRiga(p.id, { reiGioco: e.target.value })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiGuarTerm}     onChange={v => patchRiga(p.id, { reiGuarTerm: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiGuarBatt}     onChange={v => patchRiga(p.id, { reiGuarBatt: v })} /></td>
                        <td className="p-1.5"><Input placeholder="N" className="h-7 text-[11px] px-1 text-center" value={r.reiDinLib} onChange={e => patchRiga(p.id, { reiDinLib: e.target.value })} /></td>
                        <td className="p-1.5"><Input placeholder="N" className="h-7 text-[11px] px-1 text-center" value={r.reiDinPr} onChange={e => patchRiga(p.id, { reiDinPr: e.target.value })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiScrocchi}     onChange={v => patchRiga(p.id, { reiScrocchi: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.reiIntegrita}    onChange={v => patchRiga(p.id, { reiIntegrita: v })} /></td>
                      </>}

                      {/* UES */}
                      {tipoPres === "UES" && <>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1.5" value={r.uesDispositivo} onChange={e => patchRiga(p.id, { uesDispositivo: e.target.value })} /></td>
                        <td className="p-1.5">
                          <select className="w-full h-7 rounded-md border border-input px-1 text-[11px]" value={r.uesTipo} onChange={e => patchRiga(p.id, { uesTipo: e.target.value })}>
                            <option value="Antipanico">Antipanico</option>
                            <option value="Emergenza">Emergenza</option>
                          </select>
                        </td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.uesAnte} onChange={e => patchRiga(p.id, { uesAnte: e.target.value })} /></td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1.5" value={r.costruttore} onChange={e => patchRiga(p.id, { costruttore: e.target.value })} /></td>
                        <td className="p-1.5"><Input type="number" min="1960" max="2099" className="h-7 text-[11px] px-1.5 text-center w-[70px]" value={r.annoProduzione} onChange={e => patchRiga(p.id, { annoProduzione: e.target.value })} /></td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.matricola} onChange={e => patchRiga(p.id, { matricola: e.target.value })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesViteria}   onChange={v => patchRiga(p.id, { uesViteria: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesCerniere}  onChange={v => patchRiga(p.id, { uesCerniere: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesOssidaz}   onChange={v => patchRiga(p.id, { uesOssidaz: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesVernice}   onChange={v => patchRiga(p.id, { uesVernice: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesMarcaCE}   onChange={v => patchRiga(p.id, { uesMarcaCE: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesIntegrita} onChange={v => patchRiga(p.id, { uesIntegrita: v })} /></td>
                        <td className="p-1.5"><Input placeholder="N" className="h-7 text-[11px] px-1 text-center" value={r.uesDinLib} onChange={e => patchRiga(p.id, { uesDinLib: e.target.value })} /></td>
                        <td className="p-1.5"><Input placeholder="N" className="h-7 text-[11px] px-1 text-center" value={r.uesDinPr} onChange={e => patchRiga(p.id, { uesDinPr: e.target.value })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesScrocchi}  onChange={v => patchRiga(p.id, { uesScrocchi: v })} /></td>
                        <td className="p-1.5"><PNESelect value={r.uesBarraLun}  onChange={v => patchRiga(p.id, { uesBarraLun: v })} /></td>
                        <td className="p-1.5"><Input placeholder="mm" className="h-7 text-[11px] px-1 text-center" value={r.uesBarraAlt} onChange={e => patchRiga(p.id, { uesBarraAlt: e.target.value })} /></td>
                      </>}

                      {/* IDR / NSP */}
                      {(tipoPres === "IDR" || tipoPres === "NSP") && <>
                        <td className="p-1.5"><Input type="number" placeholder="m" className="h-7 text-[11px] px-1 text-center" value={r.pesoKg} onChange={e => patchRiga(p.id, { pesoKg: e.target.value })} /></td>
                        <td className="p-1.5"><Input type="number" placeholder="mm" className="h-7 text-[11px] px-1 text-center" value={r.pesoTotaleKg} onChange={e => patchRiga(p.id, { pesoTotaleKg: e.target.value })} /></td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1.5" value={r.costruttore} onChange={e => patchRiga(p.id, { costruttore: e.target.value })} /></td>
                        <td className="p-1.5"><Input type="number" min="1960" max="2099" className="h-7 text-[11px] px-1.5 text-center w-[70px]" value={r.annoProduzione} onChange={e => patchRiga(p.id, { annoProduzione: e.target.value })} /></td>
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.matricola} onChange={e => patchRiga(p.id, { matricola: e.target.value })} /></td>
                      </>}

                      {/* Altri tipi */}
                      {!["EST", "REI", "UES", "IDR", "NSP"].includes(tipoPres) && (
                        <td className="p-1.5"><Input className="h-7 text-[11px] px-1 text-center" value={r.matricola} onChange={e => patchRiga(p.id, { matricola: e.target.value })} /></td>
                      )}

                      <td className="p-1.5">
                        <Input type="date" className="h-7 text-[11px] px-1" value={r.prossimaScadenza} onChange={e => patchRiga(p.id, { prossimaScadenza: e.target.value })} />
                      </td>
                      <td className="p-1.5">
                        <select
                          className="w-full h-7 rounded-md border border-input px-1.5 text-[11px] font-semibold"
                          style={{ background: esitoBg }}
                          value={r.esito}
                          onChange={e => patchRiga(p.id, { esito: e.target.value })}
                          data-testid={`select-esito-${p.id}`}
                        >
                          <option value="ok">✅ Conforme</option>
                          <option value="anom">⚠️ Anomalia</option>
                          <option value="nc">❌ Non conforme</option>
                          <option value="nd">⊘ N.V.</option>
                        </select>
                      </td>
                      <td className="p-1.5">
                        <Input className="h-7 text-[11px] px-1.5" placeholder="Note..." value={r.note} onChange={e => patchRiga(p.id, { note: e.target.value })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* AZIONI FINALI — 3 bottoni operativi (Anteprima · Word · PDF) */}
          <div className="mt-4">
            <div className="flex flex-wrap gap-2 items-stretch">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold flex-1 min-w-[200px]"
                onClick={apriAnteprima}
                disabled={saving || totSelezionati === 0}
                data-testid="button-anteprima"
              >
                <Eye className="w-5 h-5 mr-2" />
                Anteprima
              </Button>
              <Button
                size="lg"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex-1 min-w-[200px]"
                onClick={scaricaWordDiretto}
                disabled={saving || totSelezionati === 0}
                data-testid="button-word"
              >
                <FileText className="w-5 h-5 mr-2" />
                Word — da lasciare sul posto
              </Button>
              <Button
                size="lg"
                className="bg-red-600 hover:bg-red-700 text-white font-bold flex-1 min-w-[200px]"
                onClick={stampaPdfDiretto}
                disabled={saving || totSelezionati === 0}
                data-testid="button-pdf"
              >
                <FileDown className="w-5 h-5 mr-2" />
                PDF — per allegare alla fattura
              </Button>
            </div>
            <div className="text-xs text-muted-foreground mt-2 flex items-center gap-1.5">
              <span>💾</span>
              <span>
                <b>Anteprima</b>: visiona il verbale e salvalo nello storico cliente · <b>Word</b>: scarica per modifiche/stampa · <b>PDF</b>: stampa diretta per allegare alla fattura.
                {totSelezionati === 0 ? <> Seleziona almeno un presidio per abilitare i bottoni.</> : <> Pronti <b>{totSelezionati}</b> interventi.</>}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Anteprima professionale del verbale */}
      <AnteprimaSchedaDialog
        open={anteprimaOpen}
        onClose={() => setAnteprimaOpen(false)}
        onConferma={salvaScheda}
        cliente={cliente ?? null}
        tecnicoNome={tecnico}
        tecnicoObj={tecnicoObj}
        data={data}
        tipoOperazione={tipoOperazione}
        tipoPres={tipoPres}
        noteSchedaIniziale={noteScheda}
        righe={righeAnteprima}
        saving={saving}
        onModificaGriglia={() => setAnteprimaOpen(false)}
        onResetIntestazioni={(newNote) => setNoteScheda(newNote)}
      />

      {/* Export Word/PDF diretti: l'HTML viene costruito al volo con
          renderToStaticMarkup di SchedaPrint (vedi buildSchedaPrintHtml). */}
    </div>
  );
}
