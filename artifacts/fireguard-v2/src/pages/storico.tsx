import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Search, Printer, Download, ClipboardList, FileText, ChevronRight } from "lucide-react";
import { api, type InterventoConScheda, type Cliente, type Ditta } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

const ESITI_FILTER = [
  { value: "",     label: "Tutti gli esiti" },
  { value: "ok",   label: "✅ Conforme" },
  { value: "anom", label: "⚠️ Anomalia" },
  { value: "exp",  label: "⚠️ Scaduto / fuori vita" },
  { value: "nc",   label: "❌ Non conforme" },
  { value: "nd",   label: "N.V. — Non verificato" },
];

function esitoBadge(es: string) {
  const e = (es || "").toLowerCase();
  if (e === "ok")   return { col: "#1a7a3c", bg: "#e7f6ec", label: "✅ CONFORME" };
  if (e === "anom") return { col: "#856404", bg: "#fff3cd", label: "⚠️ ANOMALIA" };
  if (e === "exp")  return { col: "#7B1C1C", bg: "#fdecea", label: "⚠️ SCADUTO" };
  if (e === "nc")   return { col: "#9b1c1c", bg: "#fdecea", label: "❌ NON CONFORME" };
  if (e === "nd")   return { col: "#555",    bg: "#eee",    label: "N.V." };
  return { col: "#555", bg: "#eee", label: es || "—" };
}

function csvEscape(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  if (s.includes(";") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function StoricoPage() {
  const [items, setItems]       = useState<InterventoConScheda[]>([]);
  const [clienti, setClienti]   = useState<Cliente[]>([]);
  const [ditta, setDitta]       = useState<Ditta | null>(null);
  const [loading, setLoading]   = useState(true);

  // Filtri
  const [search, setSearch]   = useState("");
  const [filCli, setFilCli]   = useState("");
  const [filEsito, setFilEsito] = useState("");
  const [dal, setDal]         = useState("");
  const [al, setAl]           = useState("");

  const { toast } = useToast();

  useEffect(() => {
    Promise.all([
      api.interventi.list().catch(() => [] as InterventoConScheda[]),
      api.clienti.list().catch(() => [] as Cliente[]),
      api.ditta.get().catch(() => null),
    ]).then(([i, c, d]) => {
      setItems(i);
      setClienti(c);
      setDitta(d);
      setLoading(false);
    });
  }, []);

  const filtered = useMemo(() => {
    const sLow = search.trim().toLowerCase();
    return items.filter(({ intervento: it, scheda: sc }) => {
      if (filCli && sc.clienteId !== filCli) return false;
      if (filEsito && (it.esito || "").toLowerCase() !== filEsito) return false;
      if (dal && sc.data < dal) return false;
      if (al  && sc.data > al)  return false;
      if (sLow) {
        const hay = [
          sc.clienteNome, sc.tecnico, sc.operazione, sc.norma, sc.tipoScheda,
          it.presidioCodiceSnap, it.presidioTipoSnap, it.ubicazioneSnap,
          it.matricolaSnap, it.note,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(sLow)) return false;
      }
      return true;
    });
  }, [items, search, filCli, filEsito, dal, al]);

  // KPI
  const kpi = useMemo(() => {
    const tot = filtered.length;
    let ok = 0, anom = 0, nc = 0;
    for (const { intervento: it } of filtered) {
      const e = (it.esito || "").toLowerCase();
      if (e === "ok") ok++;
      else if (e === "anom" || e === "exp") anom++;
      else if (e === "nc") nc++;
    }
    return { tot, ok, anom, nc };
  }, [filtered]);

  function esportaCSV() {
    if (filtered.length === 0) {
      toast({ title: "Nessun dato da esportare", variant: "destructive" });
      return;
    }
    const headers = ["N°", "Data", "Cliente", "Codice presidio", "Tipo", "Ubicazione", "Matricola", "Operazione", "Norma", "Tecnico", "Esito", "Note", "Prossima scadenza"];
    const rows = filtered.map(({ intervento: it, scheda: sc }, i) => [
      i + 1,
      sc.data,
      sc.clienteNome ?? "",
      it.presidioCodiceSnap,
      it.presidioTipoSnap,
      it.ubicazioneSnap,
      it.matricolaSnap,
      sc.operazione,
      sc.norma,
      sc.tecnico,
      esitoBadge(it.esito).label.replace(/^[^A-Z]+/, ""),
      it.note,
      it.prossimaScadenza ?? "",
    ]);
    const csv = [headers, ...rows].map(r => r.map(csvEscape).join(";")).join("\r\n");
    // BOM per aprire correttamente in Excel italiano
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `registro-antincendio_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({ title: "Registro esportato", description: `${filtered.length} righe in CSV` });
  }

  function stampaRegistro() {
    window.print();
  }

  // Per intestazione stampa
  const periodoLabel = useMemo(() => {
    if (dal && al)  return `${formatDateIT(dal)} → ${formatDateIT(al)}`;
    if (dal)        return `dal ${formatDateIT(dal)}`;
    if (al)         return `fino al ${formatDateIT(al)}`;
    return "tutti i periodi";
  }, [dal, al]);

  const clienteLabel = useMemo(() => {
    if (!filCli) return "Tutti i clienti";
    const c = clienti.find(x => x.id === filCli);
    return c ? `${c.id} — ${c.ragioneSociale}` : filCli;
  }, [filCli, clienti]);

  return (
    <div className="p-4 md:p-6 max-w-[1400px] mx-auto" data-testid="page-registro">
      {/* HEADER + AZIONI — nascosti in stampa */}
      <div className="print:hidden">
        <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold leading-tight">Registro Antincendio</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                D.M. 01/09/2021 art. 5 — registro completo degli interventi di manutenzione
              </p>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link href="/schede/nuova">
              <Button variant="default" size="sm" data-testid="button-nuova-scheda">
                <ClipboardList className="w-4 h-4 mr-1.5" />Nuova scheda
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={esportaCSV} data-testid="button-esporta-csv">
              <Download className="w-4 h-4 mr-1.5" />Esporta CSV
            </Button>
            <Button variant="outline" size="sm" onClick={stampaRegistro} data-testid="button-stampa-registro">
              <Printer className="w-4 h-4 mr-1.5" />Stampa registro
            </Button>
          </div>
        </div>

        {/* FILTRI */}
        <Card className="mb-3">
          <CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <div className="lg:col-span-2 space-y-1">
              <Label className="text-xs">Ricerca libera</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  placeholder="Cliente, codice, ubicazione, tecnico, note..."
                  className="pl-8 h-9 text-sm"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  data-testid="input-search-registro"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Cliente</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs"
                value={filCli}
                onChange={e => setFilCli(e.target.value)}
                data-testid="select-filtro-cliente"
              >
                <option value="">Tutti i clienti</option>
                {clienti.map(c => (
                  <option key={c.id} value={c.id}>{c.id} — {c.ragioneSociale}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Esito</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs"
                value={filEsito}
                onChange={e => setFilEsito(e.target.value)}
                data-testid="select-filtro-esito"
              >
                {ESITI_FILTER.map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Dal</Label>
                <Input type="date" className="h-9 text-xs" value={dal} onChange={e => setDal(e.target.value)} data-testid="input-dal" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Al</Label>
                <Input type="date" className="h-9 text-xs" value={al} onChange={e => setAl(e.target.value)} data-testid="input-al" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* KPI */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 text-xs">
          <div className="p-2 rounded border bg-card">
            <div className="text-muted-foreground">Interventi nel filtro</div>
            <div className="text-lg font-bold">{kpi.tot}</div>
          </div>
          <div className="p-2 rounded border bg-card">
            <div className="text-muted-foreground">Conformi</div>
            <div className="text-lg font-bold text-emerald-600">{kpi.ok}</div>
          </div>
          <div className="p-2 rounded border bg-card">
            <div className="text-muted-foreground">Anomalie / scaduti</div>
            <div className="text-lg font-bold text-amber-600">{kpi.anom}</div>
          </div>
          <div className="p-2 rounded border bg-card">
            <div className="text-muted-foreground">Non conformi</div>
            <div className="text-lg font-bold text-red-700">{kpi.nc}</div>
          </div>
        </div>
      </div>

      {/* INTESTAZIONE STAMPA — solo in stampa */}
      <div className="hidden print:block mb-3">
        <div className="flex items-start justify-between border-b-2 border-black pb-2 mb-3">
          <div>
            <div className="text-lg font-bold">{ditta?.ragioneSociale ?? "Ditta antincendio"}</div>
            <div className="text-[10px]">
              {[ditta?.indirizzo, ditta?.citta].filter(Boolean).join(" — ")}
              {ditta?.piva ? ` · P.IVA ${ditta.piva}` : ""}
              {ditta?.dm37 ? ` · D.M. 37/08 ${ditta.dm37}` : ""}
            </div>
          </div>
          <div className="text-right text-[10px]">
            Stampato il {formatDateIT(new Date().toISOString().slice(0, 10))}
          </div>
        </div>
        <h2 className="text-center text-lg font-bold uppercase tracking-wide mb-1">
          Registro Antincendio
        </h2>
        <div className="text-center text-[11px] mb-2">
          D.M. 1° settembre 2021 art. 5 — Registro dei controlli, delle verifiche e degli interventi di manutenzione
        </div>
        <div className="text-[11px] flex justify-between mb-2">
          <span><b>Cliente:</b> {clienteLabel}</span>
          <span><b>Periodo:</b> {periodoLabel}</span>
          <span><b>Esito:</b> {ESITI_FILTER.find(e => e.value === filEsito)?.label ?? "Tutti"}</span>
        </div>
        <div className="text-[11px] mb-3">
          <b>Totale interventi nel registro:</b> {kpi.tot}
          {" — "}Conformi: <b>{kpi.ok}</b>, Anomalie/scaduti: <b>{kpi.anom}</b>, Non conformi: <b>{kpi.nc}</b>
        </div>
      </div>

      {/* TABELLA REGISTRO */}
      {loading ? (
        <div className="text-center py-10 text-muted-foreground text-sm">Caricamento registro...</div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FileText className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="font-medium text-muted-foreground">Nessun intervento corrisponde ai filtri</p>
          <p className="text-xs text-muted-foreground mt-1">Modifica i filtri o crea una nuova scheda di manutenzione.</p>
        </div>
      ) : (
        <div className="border rounded-md overflow-x-auto print:border-0 print:rounded-none">
          <table className="w-full text-[11px] registro-table" style={{ minWidth: 1200 }}>
            <thead className="bg-muted print:bg-gray-100">
              <tr className="text-left">
                <th className="p-2 border-b" style={{ width: 36 }}>N°</th>
                <th className="p-2 border-b" style={{ width: 78 }}>Data</th>
                <th className="p-2 border-b" style={{ width: 200 }}>Cliente</th>
                <th className="p-2 border-b" style={{ width: 90 }}>Codice</th>
                <th className="p-2 border-b" style={{ width: 60 }}>Tipo</th>
                <th className="p-2 border-b">Operazione / Norma</th>
                <th className="p-2 border-b" style={{ width: 130 }}>Tecnico</th>
                <th className="p-2 border-b" style={{ width: 110 }}>Esito</th>
                <th className="p-2 border-b">Note</th>
                <th className="p-2 border-b" style={{ width: 90 }}>Prox. scad.</th>
                <th className="p-2 border-b print:hidden" style={{ width: 60 }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ intervento: it, scheda: sc }, idx) => {
                const b = esitoBadge(it.esito);
                return (
                  <tr key={`${sc.id}-${it.id}`} className="border-b hover:bg-accent/30 print:hover:bg-transparent" data-testid={`row-registro-${it.id}`}>
                    <td className="p-2 align-top font-mono">{idx + 1}</td>
                    <td className="p-2 align-top whitespace-nowrap">{formatDateIT(sc.data)}</td>
                    <td className="p-2 align-top">
                      <div className="font-medium leading-tight">{sc.clienteNome ?? sc.clienteId}</div>
                      <div className="text-[10px] text-muted-foreground print:text-black">{sc.clienteId}</div>
                    </td>
                    <td className="p-2 align-top font-mono font-semibold">{it.presidioCodiceSnap || "—"}</td>
                    <td className="p-2 align-top">{it.presidioTipoSnap || "—"}</td>
                    <td className="p-2 align-top">
                      <div>{sc.operazione || sc.tipoScheda}</div>
                      <div className="text-[10px] text-muted-foreground print:text-black">{sc.norma}</div>
                      {it.ubicazioneSnap && (
                        <div className="text-[10px] text-muted-foreground print:text-black">📍 {it.ubicazioneSnap}{it.matricolaSnap ? ` · matr. ${it.matricolaSnap}` : ""}</div>
                      )}
                    </td>
                    <td className="p-2 align-top">{sc.tecnico}</td>
                    <td className="p-2 align-top">
                      <span
                        className="inline-block px-1.5 py-0.5 rounded font-bold text-[10px] whitespace-nowrap"
                        style={{ background: b.bg, color: b.col, border: `1px solid ${b.col}` }}
                      >
                        {b.label}
                      </span>
                    </td>
                    <td className="p-2 align-top">{it.note || "—"}</td>
                    <td className="p-2 align-top whitespace-nowrap">{it.prossimaScadenza ? formatDateIT(it.prossimaScadenza) : "—"}</td>
                    <td className="p-2 align-top print:hidden">
                      <Link href={`/schede/${sc.id}`}>
                        <Button variant="ghost" size="sm" className="h-7 px-2" data-testid={`button-vai-scheda-${sc.id}`}>
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* FOOTER STAMPA — solo in stampa */}
      <div className="hidden print:block mt-6 text-[10px] border-t pt-2">
        <div className="grid grid-cols-3 gap-4 mt-8">
          <div>
            <div className="border-t border-black pt-1">Firma del responsabile della manutenzione</div>
          </div>
          <div>
            <div className="border-t border-black pt-1">Firma del titolare dell'attività</div>
          </div>
          <div>
            <div className="border-t border-black pt-1">Timbro</div>
          </div>
        </div>
        <p className="mt-4 text-center text-[9px]">
          Documento generato da 3E Antincendio · Conservare ai sensi del D.M. 1° settembre 2021 art. 5
        </p>
      </div>

      {/* CSS DI STAMPA */}
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 12mm 10mm; }
          body { background: #fff !important; }
          .registro-table { font-size: 9.5pt !important; min-width: 0 !important; }
          .registro-table th, .registro-table td { padding: 4px 6px !important; }
          .registro-table thead { display: table-header-group; }
          .registro-table tr { page-break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}
