import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { Users, Shield, AlertTriangle, Clock, CheckCircle, ArrowRight, ClipboardList, Flame, Building2, ChevronLeft, ChevronRight } from "lucide-react";
import { api, tipoPresidioLabel, type DashboardStats, type SchedaManutenzione } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import CalendarioMensile from "@/components/dashboard/CalendarioMensile";
import AlertScadenze from "@/components/dashboard/AlertScadenze";

function StatCard({ title, value, icon: Icon, sub, color }: {
  title: string; value: number | string; icon: React.ElementType; sub?: string; color?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className={`text-3xl font-bold mt-1 ${color || ""}`}>{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
          </div>
          <div className="p-2 rounded-lg bg-secondary">
            <Icon className="w-5 h-5 text-muted-foreground" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

const MESI_NOMI = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [schede, setSchede] = useState<SchedaManutenzione[]>([]);
  const oggi = new Date();
  const [meseSel, setMeseSel] = useState({ y: oggi.getFullYear(), m: oggi.getMonth() });

  useEffect(() => {
    api.dashboard.stats().then(setStats).catch(() => {});
    api.schede.list().then(setSchede).catch(() => {});
  }, []);

  const schedeMese = useMemo(() => {
    return schede
      .filter(s => {
        if (!s.data) return false;
        const d = new Date(s.data);
        return d.getFullYear() === meseSel.y && d.getMonth() === meseSel.m;
      })
      .sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  }, [schede, meseSel]);

  function shiftMese(delta: number) {
    setMeseSel(prev => {
      const d = new Date(prev.y, prev.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  if (!stats) {
    return (
      <div className="p-6 max-w-7xl mx-auto space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-24 bg-muted rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  const tipoData = stats.presidiPerTipo.map(({ tipo, count }) => ({
    name: tipoPresidioLabel[tipo as keyof typeof tipoPresidioLabel] || tipo,
    count,
  }));

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Riepilogo attività e stato degli impianti</p>
      </div>

      {/* ─── Alert scadenze graduali (estintori, idranti, naspi, manichette) ─── */}
      <AlertScadenze />

      <motion.div variants={container} initial="hidden" animate="show" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <motion.div variants={item}><StatCard title="Clienti attivi" value={stats.totaleClienti} icon={Building2} /></motion.div>
        <motion.div variants={item}><StatCard title="Presidi totali" value={stats.totalePresidi} icon={Shield} /></motion.div>
        <motion.div variants={item}><StatCard title="Schede registrate" value={stats.totaleSchede} icon={ClipboardList} /></motion.div>
        <motion.div variants={item}>
          <StatCard
            title="Presidi scaduti"
            value={stats.presidiScaduti}
            icon={AlertTriangle}
            color="text-destructive"
            sub={stats.presidiScaduti > 0 ? "richiede intervento" : "tutto regolare"}
          />
        </motion.div>
      </motion.div>

      <motion.div variants={container} initial="hidden" animate="show" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <motion.div variants={item}><StatCard title="Scadenze 30gg" value={stats.presidiInScadenza30} icon={Clock} color="text-amber-500" sub="da programmare" /></motion.div>
        <motion.div variants={item}><StatCard title="Scadenze 90gg" value={stats.presidiInScadenza90} icon={Clock} color="text-yellow-500" /></motion.div>
        <motion.div variants={item}><StatCard title="Estintori fuori vita" value={stats.estintoriFuoriVita} icon={Flame} color="text-destructive" sub="da sostituire" /></motion.div>
        <motion.div variants={item}><StatCard title="Estintori ultimo anno" value={stats.estintoriUltimoAnno} icon={Flame} color="text-amber-500" sub="vita residua < 12 mesi" /></motion.div>
      </motion.div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Presidi per tipo</CardTitle>
          </CardHeader>
          <CardContent>
            {tipoData.length === 0 ? (
              <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">Nessun presidio registrato</div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={tipoData} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-30} textAnchor="end" height={70} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 6, fontSize: 12 }} />
                  <Bar dataKey="count" name="Presidi" fill="hsl(var(--sidebar-primary))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Stato scadenze</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.totalePresidi === 0 ? (
              <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">Nessun dato</div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={140}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Scaduti", value: stats.presidiScaduti },
                        { name: "30gg", value: stats.presidiInScadenza30 },
                        { name: "OK", value: Math.max(0, stats.totalePresidi - stats.presidiScaduti - stats.presidiInScadenza30) },
                      ].filter(d => d.value > 0)}
                      cx="50%" cy="50%" innerRadius={40} outerRadius={60} dataKey="value"
                    >
                      {["hsl(var(--destructive))", "hsl(var(--chart-4))", "hsl(var(--chart-2))"].map((color, i) => (
                        <Cell key={i} fill={color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 6, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5 mt-2">
                  {[
                    { label: "Scaduti", val: stats.presidiScaduti, color: "bg-destructive" },
                    { label: "Entro 30gg", val: stats.presidiInScadenza30, color: "bg-amber-500" },
                    { label: "Regolari", val: Math.max(0, stats.totalePresidi - stats.presidiScaduti - stats.presidiInScadenza30), color: "bg-chart-2" },
                  ].map(({ label, val, color }) => (
                    <div key={label} className="flex items-center gap-2 text-xs">
                      <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${color}`} />
                      <span className="text-muted-foreground flex-1">{label}</span>
                      <span className="font-medium">{val}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ─── Calendario manutenzioni mensile (clienti + contatti + presidi) ─── */}
      <CalendarioMensile />

      {stats.clientiCpiInScadenza > 0 && (
        <Card className="mb-6 border-amber-500/50 bg-amber-500/5">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">CPI in scadenza</p>
              <p className="text-xs text-muted-foreground">{stats.clientiCpiInScadenza} clienti hanno il Certificato Prevenzione Incendi in scadenza entro un anno</p>
            </div>
            <Link href="/scadenzario">
              <span className="text-xs font-medium text-amber-600 cursor-pointer hover:underline">Vedi scadenzario</span>
            </Link>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CardTitle className="text-sm font-semibold whitespace-nowrap">Schede di manutenzione</CardTitle>
            <div className="flex items-center gap-1 ml-2">
              <button onClick={() => shiftMese(-1)} className="p-1 rounded hover:bg-accent" data-testid="button-mese-prev" title="Mese precedente">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold px-2 py-1 rounded bg-primary/10 text-primary min-w-[110px] text-center" data-testid="text-mese-corrente">
                {MESI_NOMI[meseSel.m]} {meseSel.y}
              </span>
              <button onClick={() => shiftMese(1)} className="p-1 rounded hover:bg-accent" data-testid="button-mese-next" title="Mese successivo">
                <ChevronRight className="w-4 h-4" />
              </button>
              {(meseSel.y !== oggi.getFullYear() || meseSel.m !== oggi.getMonth()) && (
                <button
                  onClick={() => setMeseSel({ y: oggi.getFullYear(), m: oggi.getMonth() })}
                  className="text-[10px] text-muted-foreground hover:text-foreground ml-1 underline"
                  data-testid="button-mese-oggi"
                >Oggi</button>
              )}
            </div>
            <span className="text-xs text-muted-foreground ml-2">{schedeMese.length} {schedeMese.length === 1 ? "scheda" : "schede"}</span>
          </div>
          <Link href="/schede">
            <span className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer transition-colors shrink-0">
              Vedi tutte <ArrowRight className="w-3 h-3" />
            </span>
          </Link>
        </CardHeader>
        <CardContent>
          {schedeMese.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <CheckCircle className="w-8 h-8 text-muted-foreground/40 mb-2" />
              <p className="text-sm text-muted-foreground">Nessuna scheda registrata in {MESI_NOMI[meseSel.m]} {meseSel.y}</p>
              <Link href="/schede/nuova">
                <span className="text-xs text-primary underline mt-1 cursor-pointer">Crea una scheda</span>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border max-h-[500px] overflow-y-auto">
              {schedeMese.map((s) => (
                <Link key={s.id} href={`/schede/${s.id}`}>
                  <div className="flex items-center gap-4 py-3 text-sm cursor-pointer hover:bg-accent/30 -mx-2 px-2 rounded transition-colors" data-testid={`row-scheda-${s.id}`}>
                    <ClipboardList className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{s.clienteNome || "—"}</p>
                      <p className="text-xs text-muted-foreground truncate">{s.tecnico} &mdash; {s.numeroInterventi ?? 0} interventi</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-muted-foreground">{formatDateIT(s.data)}</p>
                      <p className="text-xs text-muted-foreground/70 mt-0.5">{s.tipoScheda || "Manutenzione"}</p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
