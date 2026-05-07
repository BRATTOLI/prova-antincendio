import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Calendar as CalendarIcon, Printer, X, Phone, User, MapPin, Zap } from "lucide-react";
import { api, tipoPresidioLabel, type Cliente, type Presidio, type TipoPresidio } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const MESI_NOMI = [
  "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
  "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre",
];
const MESI_BREVI = ["GEN", "FEB", "MAR", "APR", "MAG", "GIU", "LUG", "AGO", "SET", "OTT", "NOV", "DIC"];

type TipoMeta = { ic: string; bg: string; tx: string };
const TIPI_META: Record<TipoPresidio, TipoMeta> = {
  EST: { ic: "🧯", bg: "#FDECEA", tx: "#7B1C1C" },
  REI: { ic: "🚪", bg: "#FFF3CD", tx: "#664D00" },
  UES: { ic: "🚨", bg: "#E8F5E9", tx: "#1B5E20" },
  IDR: { ic: "🚿", bg: "#D5E8F4", tx: "#0C3060" },
  NSP: { ic: "🌀", bg: "#E1F5EE", tx: "#085041" },
  MAN: { ic: "🔌", bg: "#EEEDFE", tx: "#3C3489" },
  GDP: { ic: "⚙️", bg: "#FDECEA", tx: "#501313" },
  SPK: { ic: "💧", bg: "#E1F5EE", tx: "#04342C" },
  EM:  { ic: "💡", bg: "#FFF3CD", tx: "#412402" },
  PUL: { ic: "🔴", bg: "#FDECEA", tx: "#501313" },
  RIV: { ic: "💨", bg: "#EEEDFE", tx: "#26215C" },
  RCA: { ic: "🌡️", bg: "#EAF3DE", tx: "#173404" },
  CEN: { ic: "🖥️", bg: "#D5E8F4", tx: "#0C3060" },
  EFC: { ic: "🌬️", bg: "#FAECE7", tx: "#4A1B0C" },
  SEG: { ic: "🔰", bg: "#EAF3DE", tx: "#173404" },
  LIB: { ic: "📋", bg: "#F0F0F0", tx: "#222222" },
};

type GruppoCliente = {
  cliente: Cliente | null;
  label: string;
  indirizzoCompleto: string;
  presidi: Presidio[];
};

function buildGruppi(presidi: Presidio[], clienti: Cliente[]): Record<string, GruppoCliente> {
  const cliMap = new Map<string, Cliente>();
  clienti.forEach((c) => cliMap.set(c.id, c));
  const groups: Record<string, GruppoCliente> = {};
  for (const p of presidi) {
    const cli = cliMap.get(p.clienteId) || null;
    const key = p.clienteId || "__sconosciuto";
    const label = cli?.ragioneSociale || p.clienteNome || "Cliente sconosciuto";
    const indirizzoCompleto = cli
      ? [cli.indirizzo, cli.cap, cli.paese].filter(Boolean).join(" ").trim()
      : "";
    if (!groups[key]) {
      groups[key] = { cliente: cli, label, indirizzoCompleto, presidi: [] };
    }
    groups[key].presidi.push(p);
  }
  return groups;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default function CalendarioMensile() {
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [anno, setAnno] = useState<number>(new Date().getFullYear());
  const [meseAperto, setMeseAperto] = useState<number | null>(null);

  useEffect(() => {
    api.presidi.list().then(setPresidi).catch(() => {});
    api.clienti.list().then(setClienti).catch(() => {});
  }, []);

  const oggi = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const tra30 = useMemo(() => {
    const d = new Date(oggi);
    d.setDate(oggi.getDate() + 30);
    return d;
  }, [oggi]);

  /* ─── Anni disponibili (dai presidi con scadenza, + anno corrente) ─── */
  const anniDisponibili = useMemo(() => {
    const set = new Set<number>();
    set.add(new Date().getFullYear());
    for (const p of presidi) {
      if (p.prossimaScadenza) {
        const d = new Date(p.prossimaScadenza);
        if (!isNaN(d.getTime())) set.add(d.getFullYear());
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [presidi]);

  /* ─── Conteggio presidi per mese (anno selezionato) ─── */
  const conteggioPerMese = useMemo(() => {
    const conteggi = new Array(12).fill(0) as number[];
    const urgenti = new Array(12).fill(0) as number[];
    for (const p of presidi) {
      if (!p.prossimaScadenza) continue;
      const d = new Date(p.prossimaScadenza);
      if (isNaN(d.getTime()) || d.getFullYear() !== anno) continue;
      const m = d.getMonth();
      conteggi[m]++;
      if (d <= tra30) urgenti[m]++;
    }
    return { conteggi, urgenti };
  }, [presidi, anno, tra30]);

  /* ─── Presidi del mese aperto, raggruppati per cliente ─── */
  const datiMeseAperto = useMemo(() => {
    if (meseAperto === null) return null;
    const list = presidi.filter((p) => {
      if (!p.prossimaScadenza) return false;
      const d = new Date(p.prossimaScadenza);
      return !isNaN(d.getTime()) && d.getFullYear() === anno && d.getMonth() === meseAperto;
    });
    const gruppi = buildGruppi(list, clienti);
    const keys = Object.keys(gruppi).sort((a, b) =>
      gruppi[a].label.localeCompare(gruppi[b].label)
    );
    return { list, gruppi, keys, totale: list.length };
  }, [meseAperto, presidi, clienti, anno]);

  const meseAtt = new Date().getMonth();
  const annoAtt = new Date().getFullYear();

  /* ─── Stampa lista lavoro mese ─── */
  const stampaListaMese = () => {
    if (!datiMeseAperto || meseAperto === null) return;
    const nomeMese = MESI_NOMI[meseAperto];
    const oggiStr = new Date().toLocaleDateString("it-IT");

    let html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Lista manutenzioni ${nomeMese} ${anno}</title>`;
    html += `<style>
      @page { size: A4; margin: 12mm; }
      body { font-family: Arial, sans-serif; font-size: 10pt; color: #000; margin: 0; }
      .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #1A4F8A; padding-bottom: 8px; margin-bottom: 14px; }
      .head .rs { font-size: 14pt; font-weight: bold; color: #1A4F8A; }
      .head .sub { font-size: 9pt; color: #555; margin-top: 2px; }
      .head .data { font-size: 9pt; color: #888; }
      h2 { color: #1A4F8A; margin: 0 0 4px 0; font-size: 14pt; }
      .intro { margin: 0 0 14px 0; font-size: 9pt; color: #555; }
      .cli-block { margin-bottom: 18px; page-break-inside: avoid; }
      .cli-head { background: #1A4F8A; color: #fff; padding: 7px 12px; font-size: 11pt; font-weight: bold; display: flex; justify-content: space-between; align-items: center; }
      .cli-meta { font-size: 8pt; font-weight: 400; opacity: .9; margin-top: 2px; }
      table { border-collapse: collapse; width: 100%; font-size: 8pt; }
      th { background: #e6f0fa; padding: 4px 6px; border: 1px solid #c0d4ee; text-align: left; }
      th.c { text-align: center; }
      td { padding: 4px 6px; border: 1px solid #ddd; vertical-align: top; }
      td.c { text-align: center; }
      td.cod { font-weight: bold; color: #1A4F8A; }
      td.matr { font-family: monospace; }
      .urg { background: #fff3f3; }
      .urg td.scad { color: #C0392B; font-weight: bold; }
      .badge-urg { display: inline-block; background: #fdecea; color: #9b1c1c; border-radius: 5px; padding: 1px 6px; font-size: 8pt; font-weight: bold; }
      .badge-pia { display: inline-block; background: #fff3cd; color: #856404; border-radius: 5px; padding: 1px 6px; font-size: 8pt; font-weight: bold; }
      .nota-line { font-size: 7.5pt; color: #888; padding: 3px 8px; border: 1px solid #ddd; border-top: none; background: #fafafa; }
    </style></head><body>`;

    html += `<div class="head"><div><div class="rs">3E Antincendio</div><div class="sub">Lista lavoro tecnici manutentori</div></div><div class="data">Stampato il ${escapeHtml(oggiStr)}</div></div>`;
    html += `<h2>📅 Lista Manutenzioni — ${escapeHtml(nomeMese)} ${anno}</h2>`;
    html += `<p class="intro">Totale presidi in scadenza: <b>${datiMeseAperto.totale}</b> — distribuiti su <b>${datiMeseAperto.keys.length}</b> client${datiMeseAperto.keys.length === 1 ? "e" : "i"}.</p>`;

    for (const key of datiMeseAperto.keys) {
      const g = datiMeseAperto.gruppi[key];
      const ref = g.cliente?.referente || "";
      const tel = g.cliente?.telefono || "";
      html += `<div class="cli-block"><div class="cli-head"><div><div>${escapeHtml(g.label)}${g.indirizzoCompleto ? ` — ${escapeHtml(g.indirizzoCompleto)}` : ""}</div><div class="cli-meta">${ref ? `👤 ${escapeHtml(ref)}` : ""}${ref && tel ? "  " : ""}${tel ? `📞 ${escapeHtml(tel)}` : ""}</div></div><div>${g.presidi.length} presid${g.presidi.length === 1 ? "io" : "i"}</div></div>`;
      html += `<table><thead><tr><th>Codice</th><th>Tipo</th><th>Ubicazione</th><th>Matricola</th><th class="c">Scadenza</th><th class="c">Rev.</th><th class="c">Coll.</th><th class="c">Fine vita</th><th>Note / Istruzioni</th><th class="c">Eseguita ✓</th></tr></thead><tbody>`;
      for (const p of g.presidi) {
        const d = p.prossimaScadenza ? new Date(p.prossimaScadenza) : null;
        const isUrg = !!d && d <= tra30;
        const meta = TIPI_META[p.tipo];
        const tipoLabel = `${meta.ic} ${tipoPresidioLabel[p.tipo]}`;
        const scadStr = p.prossimaScadenza ? formatDateIT(p.prossimaScadenza) : "—";
        html += `<tr class="${isUrg ? "urg" : ""}">`;
        html += `<td class="cod">${escapeHtml(p.codice || "—")}</td>`;
        html += `<td>${tipoLabel}</td>`;
        html += `<td>${escapeHtml(p.ubicazione || "—")}</td>`;
        html += `<td class="matr">${escapeHtml(p.matricola || "—")}</td>`;
        html += `<td class="c scad">${escapeHtml(scadStr)}</td>`;
        html += `<td class="c">${p.annoRevisione ?? "—"}</td>`;
        html += `<td class="c">${p.annoCollaudo ?? "—"}</td>`;
        html += `<td class="c">${p.annoVitaFine ?? "—"}</td>`;
        html += `<td style="color:#aaa">___________________________</td>`;
        html += `<td class="c" style="font-size:13pt">☐</td>`;
        html += `</tr>`;
      }
      html += `</tbody></table><div class="nota-line">Note generali intervento: _________________________________________________________________</div></div>`;
    }

    html += `</body></html>`;
    const w = window.open("", "_blank", "width=1024,height=768");
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400);
  };

  return (
    <Card className="mb-6">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-primary" />
            Calendario manutenzioni — clienti, contatti e presidi per mese
          </CardTitle>
          <div className="flex items-center gap-2">
            <label htmlFor="cal-anno-sel" className="text-xs text-muted-foreground">Anno:</label>
            <select
              id="cal-anno-sel"
              value={anno}
              onChange={(e) => setAnno(parseInt(e.target.value))}
              className="text-xs border border-border rounded px-2 py-1 bg-background"
              data-testid="select-cal-anno"
            >
              {anniDisponibili.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {MESI_NOMI.map((nome, i) => {
            const cnt = conteggioPerMese.conteggi[i];
            const urg = conteggioPerMese.urgenti[i];
            const isPast = anno < annoAtt || (anno === annoAtt && i < meseAtt);
            const isAtt = anno === annoAtt && i === meseAtt;
            const vuoto = cnt === 0;

            const tone =
              vuoto ? "bg-muted/40 border-border opacity-60" :
              urg > 0 ? "bg-destructive/10 border-destructive/40" :
              "bg-primary/5 border-primary/30";
            const badgeBg =
              vuoto ? "bg-muted text-muted-foreground" :
              urg > 0 ? "bg-destructive text-destructive-foreground" :
              "bg-primary text-primary-foreground";

            return (
              <button
                key={i}
                disabled={vuoto}
                onClick={() => setMeseAperto(i)}
                title={`${nome} ${anno}: ${cnt} presidi in scadenza`}
                className={`relative rounded-lg border-2 p-2 text-center transition-all ${tone} ${
                  isAtt ? "ring-2 ring-primary ring-offset-1" : ""
                } ${vuoto ? "cursor-default" : "cursor-pointer hover:-translate-y-0.5 hover:shadow"}`}
                data-testid={`button-cal-mese-${i}`}
              >
                <div className="text-xs font-bold">{MESI_BREVI[i]}</div>
                <div className="text-[10px] text-muted-foreground">
                  {anno}{isPast && !isAtt ? " ✓" : ""}
                </div>
                <span className={`mt-1 inline-block min-w-[24px] h-5 leading-5 rounded-full text-[11px] font-bold px-1.5 ${badgeBg}`}>
                  {cnt || "—"}
                </span>
                {urg > 0 && (
                  <div className="text-[9px] font-bold text-amber-700 mt-1 flex items-center justify-center gap-0.5">
                    <Zap className="w-2.5 h-2.5" /> {urg} urg.
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </CardContent>

      {/* ─── Dialog dettaglio mese ─── */}
      <Dialog open={meseAperto !== null} onOpenChange={(o) => { if (!o) setMeseAperto(null); }}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle className="text-base">
                📅 {meseAperto !== null ? MESI_NOMI[meseAperto] : ""} {anno}
                {datiMeseAperto && (
                  <span className="font-normal text-sm text-muted-foreground ml-2">
                    — {datiMeseAperto.totale} presid{datiMeseAperto.totale === 1 ? "io" : "i"} in scadenza
                  </span>
                )}
              </DialogTitle>
              <div className="flex gap-2">
                {datiMeseAperto && datiMeseAperto.totale > 0 && (
                  <Button size="sm" variant="outline" onClick={stampaListaMese} data-testid="button-stampa-mese">
                    <Printer className="w-4 h-4 mr-1" /> Stampa lista
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setMeseAperto(null)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </DialogHeader>

          {!datiMeseAperto || datiMeseAperto.totale === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              ✅ Nessun presidio in scadenza per {meseAperto !== null ? MESI_NOMI[meseAperto] : ""} {anno}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge className="bg-destructive/10 text-destructive border border-destructive/30">🔴 Urgente (&lt;30gg)</Badge>
                <Badge className="bg-amber-500/10 text-amber-700 border border-amber-500/30">🟡 Pianifica</Badge>
                <span className="text-muted-foreground">— <b>{datiMeseAperto.keys.length}</b> clienti coinvolti</span>
              </div>

              {datiMeseAperto.keys.map((key) => {
                const g = datiMeseAperto.gruppi[key];
                const ref = g.cliente?.referente || "";
                const tel = g.cliente?.telefono || "";
                return (
                  <div key={key} className="border border-border rounded-lg overflow-hidden">
                    <div className="bg-primary text-primary-foreground px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm truncate">
                          {g.cliente ? (
                            <Link href={`/clienti/${g.cliente.id}`}>
                              <span className="hover:underline cursor-pointer">{g.label}</span>
                            </Link>
                          ) : g.label}
                        </div>
                        {g.indirizzoCompleto && (
                          <div className="text-[11px] opacity-80 mt-0.5 flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 shrink-0" /> {g.indirizzoCompleto}
                          </div>
                        )}
                        {(ref || tel) && (
                          <div className="text-[11px] opacity-90 mt-1 flex items-center gap-3 flex-wrap">
                            {ref && <span className="flex items-center gap-1"><User className="w-3 h-3" /> {ref}</span>}
                            {tel && <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {tel}</span>}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] bg-white/20 rounded-full px-2.5 py-1 shrink-0">
                        {g.presidi.length} presid{g.presidi.length === 1 ? "io" : "i"}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px]">
                        <thead className="bg-muted/40">
                          <tr className="text-[10px] text-primary font-semibold">
                            <th className="text-left px-2 py-1.5">Codice</th>
                            <th className="text-left px-2 py-1.5">Tipo</th>
                            <th className="text-left px-2 py-1.5">Ubicazione</th>
                            <th className="text-left px-2 py-1.5">Matricola</th>
                            <th className="text-center px-2 py-1.5">Scadenza</th>
                            <th className="text-center px-2 py-1.5 text-amber-700">Rev.</th>
                            <th className="text-center px-2 py-1.5 text-emerald-700">Coll.</th>
                            <th className="text-center px-2 py-1.5 text-destructive">Fine vita</th>
                            <th className="text-center px-2 py-1.5">Stato</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.presidi.map((p, pi) => {
                            const d = p.prossimaScadenza ? new Date(p.prossimaScadenza) : null;
                            const isUrg = !!d && d <= tra30;
                            const meta = TIPI_META[p.tipo];
                            return (
                              <tr key={p.id} className={`border-t border-border ${isUrg ? "bg-destructive/5" : pi % 2 ? "bg-muted/20" : ""}`}>
                                <td className="px-2 py-1.5 font-bold text-primary whitespace-nowrap">
                                  <Link href={`/presidi/${p.id}`}>
                                    <span className="hover:underline cursor-pointer">{p.codice || "—"}</span>
                                  </Link>
                                </td>
                                <td className="px-2 py-1.5 whitespace-nowrap">
                                  <span style={{ background: meta.bg, color: meta.tx }} className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium">
                                    {meta.ic} {tipoPresidioLabel[p.tipo]}
                                  </span>
                                </td>
                                <td className="px-2 py-1.5 text-muted-foreground">{p.ubicazione || "—"}</td>
                                <td className="px-2 py-1.5 font-mono text-[10px]">{p.matricola || "—"}</td>
                                <td className={`px-2 py-1.5 text-center font-semibold whitespace-nowrap ${isUrg ? "text-destructive" : "text-amber-700"}`}>
                                  {p.prossimaScadenza ? formatDateIT(p.prossimaScadenza) : "—"}
                                </td>
                                <td className="px-2 py-1.5 text-center">{p.annoRevisione ?? <span className="text-muted-foreground/40">—</span>}</td>
                                <td className="px-2 py-1.5 text-center">{p.annoCollaudo ?? <span className="text-muted-foreground/40">—</span>}</td>
                                <td className="px-2 py-1.5 text-center">{p.annoVitaFine ?? <span className="text-muted-foreground/40">—</span>}</td>
                                <td className="px-2 py-1.5 text-center">
                                  {isUrg ? (
                                    <span className="inline-block bg-destructive/10 text-destructive rounded px-1.5 py-0.5 text-[9px] font-bold">🔴 Urgente</span>
                                  ) : (
                                    <span className="inline-block bg-amber-500/10 text-amber-700 rounded px-1.5 py-0.5 text-[9px] font-bold">🟡 Pianifica</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
