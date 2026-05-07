import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { CalendarClock, AlertTriangle, Clock, CheckCircle, Calendar } from "lucide-react";
import { api, type Presidio, type Cliente, tipoPresidioLabel } from "@/lib/api";
import { formatDateIT, scadenzaStatus, scadenzaLabel, type ScadenzaStatus } from "@/lib/dateUtils";
import { Badge } from "@/components/ui/badge";
import { differenceInDays } from "date-fns";

type ScadenzaEntry = {
  id: string;
  tipo: "presidio" | "cpi" | "contratto";
  label: string;
  codice: string;
  clienteId: string;
  clienteNome: string;
  data: string;
  status: ScadenzaStatus;
  daysLeft: number;
  href: string;
};

const MESI_NOMI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];

function monthKey(iso: string): string {
  return iso.slice(0, 7); // YYYY-MM
}

export default function ScadenzarioPage() {
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [filterStatus, setFilterStatus] = useState<"" | ScadenzaStatus>("");
  const [filterMonth, setFilterMonth] = useState<string>(""); // YYYY-MM

  useEffect(() => {
    api.presidi.list().then(setPresidi).catch(() => {});
    api.clienti.list().then(setClienti).catch(() => {});
  }, []);

  const now = new Date();

  const entries: ScadenzaEntry[] = [
    ...presidi.filter(p => p.prossimaScadenza).map(p => {
      const cliente = clienti.find(c => c.id === p.clienteId);
      const d = new Date(p.prossimaScadenza!);
      return {
        id: `p-${p.id}`,
        tipo: "presidio" as const,
        label: `${tipoPresidioLabel[p.tipo]} — ${p.ubicazione || p.codice}`,
        codice: p.codice,
        clienteId: p.clienteId,
        clienteNome: p.clienteNome || cliente?.ragioneSociale || "—",
        data: p.prossimaScadenza!,
        status: scadenzaStatus(p.prossimaScadenza),
        daysLeft: differenceInDays(d, now),
        href: `/presidi/${p.id}`,
      };
    }),
    ...clienti.filter(c => c.cpiScadenza).map(c => {
      const d = new Date(c.cpiScadenza!);
      return {
        id: `cpi-${c.id}`,
        tipo: "cpi" as const,
        label: "CPI — Certificato Prevenzione Incendi",
        codice: c.cpiNumero || c.id,
        clienteId: c.id,
        clienteNome: c.ragioneSociale,
        data: c.cpiScadenza!,
        status: scadenzaStatus(c.cpiScadenza),
        daysLeft: differenceInDays(d, now),
        href: `/clienti/${c.id}`,
      };
    }),
    ...clienti.filter(c => c.contrattoScadenza).map(c => {
      const d = new Date(c.contrattoScadenza!);
      return {
        id: `con-${c.id}`,
        tipo: "contratto" as const,
        label: "Contratto manutenzione",
        codice: c.contrattoNumero || c.id,
        clienteId: c.id,
        clienteNome: c.ragioneSociale,
        data: c.contrattoScadenza!,
        status: scadenzaStatus(c.contrattoScadenza),
        daysLeft: differenceInDays(d, now),
        href: `/clienti/${c.id}`,
      };
    }),
  ].sort((a, b) => a.daysLeft - b.daysLeft);

  /* ─── Calendario 12 mesi a partire dal mese corrente ─── */
  const calendarMonths = useMemo(() => {
    const months: { key: string; mese: string; anno: number; count: number; status: "vuoto" | "ok" | "urgente" | "scaduto" }[] = [];
    const base = new Date(now.getFullYear(), now.getMonth(), 1);
    for (let i = 0; i < 12; i++) {
      const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const inMonth = entries.filter(e => monthKey(e.data) === key);
      const hasScad = inMonth.some(e => e.status === "scaduto");
      const hasUrg  = inMonth.some(e => e.status === "urgente");
      const status: "vuoto" | "ok" | "urgente" | "scaduto" =
        inMonth.length === 0 ? "vuoto" : hasScad ? "scaduto" : hasUrg ? "urgente" : "ok";
      months.push({
        key,
        mese: MESI_NOMI[d.getMonth()],
        anno: d.getFullYear(),
        count: inMonth.length,
        status,
      });
    }
    return months;
  }, [entries]);

  const filtered = entries
    .filter(e => !filterStatus || e.status === filterStatus)
    .filter(e => !filterMonth || monthKey(e.data) === filterMonth);

  const counts = {
    scaduto: entries.filter(e => e.status === "scaduto").length,
    urgente: entries.filter(e => e.status === "urgente").length,
    attenzione: entries.filter(e => e.status === "attenzione").length,
    ok: entries.filter(e => e.status === "ok").length,
  };

  const statusIcon = (s: ScadenzaStatus) => {
    if (s === "scaduto") return <AlertTriangle className="w-4 h-4 text-destructive" />;
    if (s === "urgente") return <Clock className="w-4 h-4 text-amber-500" />;
    if (s === "attenzione") return <CalendarClock className="w-4 h-4 text-yellow-500" />;
    return <CheckCircle className="w-4 h-4 text-emerald-500" />;
  };

  const statusBg = (s: ScadenzaStatus) => {
    if (s === "scaduto") return "border-l-4 border-l-destructive";
    if (s === "urgente") return "border-l-4 border-l-amber-500";
    if (s === "attenzione") return "border-l-4 border-l-yellow-500";
    return "border-l-4 border-l-emerald-500";
  };

  const daysText = (days: number) => {
    if (days < 0) return `Scaduto da ${Math.abs(days)} giorni`;
    if (days === 0) return "Scade oggi";
    return `Scade tra ${days} giorni`;
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold">Scadenzario</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Calendario e lista — tutte le scadenze ordinate per urgenza</p>
      </div>

      {/* ─── KPI per stato ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {([
          { key: "scaduto", label: "Scaduti", count: counts.scaduto, color: "text-destructive", bg: "bg-destructive/10 border-destructive/20" },
          { key: "urgente", label: "Entro 30gg", count: counts.urgente, color: "text-amber-500", bg: "bg-amber-500/10 border-amber-500/20" },
          { key: "attenzione", label: "Entro 90gg", count: counts.attenzione, color: "text-yellow-500", bg: "bg-yellow-500/10 border-yellow-500/20" },
          { key: "ok", label: "Regolari", count: counts.ok, color: "text-emerald-500", bg: "bg-emerald-500/10 border-emerald-500/20" },
        ] as const).map(({ key, label, count, color, bg }) => (
          <button key={key} onClick={() => setFilterStatus(filterStatus === key ? "" : key)}
            className={`p-3 rounded-lg border text-left transition-all ${bg} ${filterStatus === key ? "ring-2 ring-offset-1 ring-primary" : ""}`}
            data-testid={`button-filter-${key}`}
          >
            <p className={`text-2xl font-bold ${color}`}>{count}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </button>
        ))}
      </div>

      {/* ─── Calendario 12 mesi ─── */}
      <div className="rounded-lg border bg-card p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">Calendario 12 mesi</h2>
          </div>
          {filterMonth && (
            <button
              onClick={() => setFilterMonth("")}
              className="text-xs text-primary hover:underline"
              data-testid="button-reset-month-filter"
            >
              Mostra tutti i mesi
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {calendarMonths.map((m) => {
            const isActive = filterMonth === m.key;
            const isVuoto = m.status === "vuoto";
            const tone =
              m.status === "scaduto" ? "bg-destructive/10 border-destructive/40" :
              m.status === "urgente" ? "bg-amber-500/10 border-amber-500/40" :
              m.status === "ok"      ? "bg-emerald-500/10 border-emerald-500/40" :
                                        "bg-muted/40 border-border opacity-60";
            const badgeBg =
              m.status === "scaduto" ? "bg-destructive text-destructive-foreground" :
              m.status === "urgente" ? "bg-amber-500 text-white" :
              m.status === "ok"      ? "bg-primary text-primary-foreground" :
                                        "bg-muted text-muted-foreground";
            return (
              <button
                key={m.key}
                disabled={isVuoto && !isActive}
                onClick={() => setFilterMonth(isActive ? "" : m.key)}
                className={`relative rounded-lg border-2 p-2 text-center transition-all ${tone} ${
                  isActive ? "ring-2 ring-primary ring-offset-1 -translate-y-0.5 shadow-md" : ""
                } ${isVuoto ? "cursor-default" : "cursor-pointer hover:-translate-y-0.5 hover:shadow"}`}
                data-testid={`button-month-${m.key}`}
              >
                <div className="text-xs font-bold">{m.mese}</div>
                <div className="text-[10px] text-muted-foreground">{m.anno}</div>
                <span className={`mt-1 inline-block min-w-[24px] h-5 leading-5 rounded-full text-[11px] font-bold px-1.5 ${badgeBg}`}>
                  {m.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Lista scadenze ─── */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <CheckCircle className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="font-medium text-muted-foreground">
            {filterMonth
              ? `Nessuna scadenza nel mese selezionato`
              : filterStatus
                ? `Nessuna scadenza con stato "${scadenzaLabel(filterStatus)}"`
                : "Nessuna scadenza registrata"}
          </p>
        </div>
      ) : (
        <motion.div className="space-y-2" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.02 } } }}>
          {filtered.map(entry => (
            <motion.div key={entry.id} variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }} data-testid={`row-scadenza-${entry.id}`}>
              <Link href={entry.href}>
                <div className={`flex items-center gap-4 p-4 bg-card rounded-lg cursor-pointer hover:bg-accent/30 transition-colors ${statusBg(entry.status)}`}>
                  <div className="shrink-0">{statusIcon(entry.status)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm">{entry.label}</span>
                      <Badge variant="outline" className="text-xs font-mono">{entry.codice}</Badge>
                      {entry.tipo === "cpi" && <Badge variant="secondary" className="text-xs">CPI</Badge>}
                      {entry.tipo === "contratto" && <Badge variant="secondary" className="text-xs">Contratto</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{entry.clienteNome}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-medium">{formatDateIT(entry.data)}</p>
                    <p className={`text-xs mt-0.5 ${entry.status === "scaduto" ? "text-destructive" : entry.status === "urgente" ? "text-amber-500" : entry.status === "attenzione" ? "text-yellow-500" : "text-emerald-500"}`}>
                      {daysText(entry.daysLeft)}
                    </p>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}
