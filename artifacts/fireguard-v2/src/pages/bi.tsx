import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { TrendingUp, Users, Shield, ClipboardList, Receipt, Activity } from "lucide-react";
import { api, esitoLabel } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

const TIPO_LABELS: Record<string, string> = {
  EST: "Estintori", REI: "Porte REI", UES: "Uscite emerg.", IDR: "Idranti",
  NSP: "Naspi", MAN: "Manichette", GDP: "Gruppi pompa", SPK: "Sprinkler",
  EM: "Emergenza", PUL: "Pulsanti", RIV: "Rivelatori", RCA: "Centrali",
  CEN: "Centrali", EFC: "EFC", SEG: "Segnaletica", LIB: "Libretti",
};

interface BIStats {
  totali: { clienti: number; presidi: number; schede: number; interventi: number; preventivi: number };
  interventiPerMese: { mese: string; count: number }[];
  presidiPerTipo: { tipo: string; count: number }[];
  esitiDistribuzione: { esito: string; count: number }[];
  materialiConsumati: { codice: string; descrizione: string; quantita: string; totale: string }[];
  preventiviPerStato: { stato: string; count: number; totale: string }[];
  periodoDa: string;
  periodoA: string;
}

function fmtMese(s: string) {
  const [y, m] = s.split("-");
  const mesi = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
  return `${mesi[Number(m)-1]} ${y.slice(2)}`;
}
function fmtEUR(v: string | number) {
  const n = typeof v === "string" ? Number(v) : v;
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(isFinite(n) ? n : 0);
}

const ESITO_COLORS: Record<string, string> = {
  ok: "hsl(142 71% 45%)", nc: "hsl(38 92% 50%)", anom: "hsl(6 64% 46%)",
  exp: "hsl(0 0% 50%)", nd: "hsl(213 60% 60%)",
};

export default function BIPage() {
  const { toast } = useToast();
  const { resolvedTheme } = useTheme();
  const [stats, setStats] = useState<BIStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    api.bi.stats()
      .then(setStats)
      .catch(err => toast({ title: (err as Error).message || "Errore caricamento statistiche", variant: "destructive" }))
      .finally(() => setLoading(false));
  }, [toast]);

  // Evita flash dei colori del grafico al primo render: aspetta che next-themes risolva il tema persistito
  const isDark = mounted && resolvedTheme === "dark";
  const axisColor = isDark ? "hsl(215 20% 65%)" : "hsl(0 0% 35%)";
  const gridColor = isDark ? "hsl(217 32% 22%)" : "hsl(0 0% 88%)";
  const tooltipBg  = isDark ? "hsl(222 47% 11%)" : "#fff";
  const tooltipBd  = isDark ? "hsl(217 32% 22%)" : "hsl(0 0% 88%)";
  const PIE_COLORS = ["hsl(213 68% 32%)","hsl(6 64% 46%)","hsl(43 74% 50%)","hsl(173 58% 39%)","hsl(280 50% 50%)","hsl(197 37% 35%)","hsl(120 40% 45%)","hsl(330 60% 50%)"];

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <p className="text-sm text-muted-foreground">Caricamento statistiche...</p>
      </div>
    );
  }
  if (!stats) return null;

  const presidiData = stats.presidiPerTipo.map(p => ({ tipo: TIPO_LABELS[p.tipo] ?? p.tipo, count: p.count }));
  const esitiData = stats.esitiDistribuzione.map(e => ({ esito: esitoLabel[e.esito] ?? e.esito, count: e.count, color: ESITO_COLORS[e.esito] ?? "#888" }));

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="mb-6 flex flex-wrap items-baseline gap-2">
        <h1 className="text-xl font-bold">Business Intelligence</h1>
        <p className="text-muted-foreground text-sm">
          Periodo: {stats.periodoDa} → {stats.periodoA}
        </p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
        <KPI icon={Users} label="Clienti" value={stats.totali.clienti} />
        <KPI icon={Shield} label="Presidi" value={stats.totali.presidi} />
        <KPI icon={ClipboardList} label="Schede" value={stats.totali.schede} />
        <KPI icon={Activity} label="Interventi" value={stats.totali.interventi} />
        <KPI icon={Receipt} label="Preventivi" value={stats.totali.preventivi} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {/* Interventi per mese */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Interventi negli ultimi 12 mesi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div style={{ width: "100%", height: 280 }}>
              <ResponsiveContainer>
                <BarChart data={stats.interventiPerMese.map(d => ({ ...d, mese: fmtMese(d.mese) }))} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="mese" tick={{ fontSize: 11, fill: axisColor }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} />
                  <Tooltip contentStyle={{ background: tooltipBg, border: `1px solid ${tooltipBd}`, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(213 68% 32%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Presidi per tipo */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Presidi gestiti per tipo</CardTitle>
          </CardHeader>
          <CardContent>
            <div style={{ width: "100%", height: 280 }}>
              <ResponsiveContainer>
                <BarChart data={presidiData} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} />
                  <YAxis dataKey="tipo" type="category" width={90} tick={{ fontSize: 11, fill: axisColor }} />
                  <Tooltip contentStyle={{ background: tooltipBg, border: `1px solid ${tooltipBd}`, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(6 64% 46%)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Esiti */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Esiti interventi (12 mesi)</CardTitle>
          </CardHeader>
          <CardContent>
            {esitiData.length === 0 ? (
              <p className="text-sm text-muted-foreground py-12 text-center">Nessun intervento nel periodo</p>
            ) : (
              <div style={{ width: "100%", height: 280 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={esitiData} dataKey="count" nameKey="esito" outerRadius={90} label={(e) => `${e.esito}: ${e.count}`}>
                      {esitiData.map((d, i) => <Cell key={i} fill={d.color} />)}
                    </Pie>
                    <Legend wrapperStyle={{ fontSize: 12, color: axisColor }} />
                    <Tooltip contentStyle={{ background: tooltipBg, border: `1px solid ${tooltipBd}`, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Preventivi per stato */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Preventivi {new Date().getFullYear()}</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.preventiviPerStato.length === 0 ? (
              <p className="text-sm text-muted-foreground py-12 text-center">Nessun preventivo quest'anno</p>
            ) : (
              <div className="space-y-2">
                {stats.preventiviPerStato.map((p, i) => (
                  <div key={p.stato} className="flex items-center justify-between p-3 rounded-md bg-secondary/40">
                    <div className="flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                      <span className="text-sm font-medium capitalize">{p.stato}</span>
                      <span className="text-xs text-muted-foreground">({p.count})</span>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{fmtEUR(p.totale)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Materiali consumati */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Materiali consumati — anno {new Date().getFullYear()}</CardTitle>
          <p className="text-xs text-muted-foreground">Da preventivi inviati o accettati</p>
        </CardHeader>
        <CardContent>
          {stats.materialiConsumati.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Nessun materiale consumato (servono preventivi inviati/accettati con voci compilate)</p>
          ) : (
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="text-left font-medium px-3 py-2">Codice</th>
                    <th className="text-left font-medium px-3 py-2">Descrizione</th>
                    <th className="text-right font-medium px-3 py-2">Quantità</th>
                    <th className="text-right font-medium px-3 py-2">Totale</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.materialiConsumati.map((m, i) => (
                    <tr key={i} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-3 py-2 font-mono text-xs">{m.codice || "—"}</td>
                      <td className="px-3 py-2">{m.descrizione}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{Number(m.quantita).toLocaleString("it-IT")}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">{fmtEUR(m.totale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function KPI({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-primary/10 text-primary flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground truncate">{label}</p>
            <p className="text-xl font-bold tabular-nums">{value.toLocaleString("it-IT")}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
