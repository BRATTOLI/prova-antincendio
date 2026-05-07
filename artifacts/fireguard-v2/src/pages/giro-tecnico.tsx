import { useEffect, useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Route, MapPin, Phone, User, Shield, ChevronRight, Clock, Building2 } from "lucide-react";
import { api, type GiroTecnicoResponse, tipoPresidioLabel } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

function meseCorrente(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function meseLabel(mese: string): string {
  const [y, m] = mese.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
}

function fmtMin(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

export default function GiroTecnicoPage() {
  const { toast } = useToast();
  const [mese, setMese] = useState<string>(meseCorrente());
  const [data, setData] = useState<GiroTecnicoResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [openZone, setOpenZone] = useState<Set<string>>(new Set());

  useEffect(() => {
    setLoading(true);
    api.giroTecnico.get(mese)
      .then(d => { setData(d); setOpenZone(new Set()); })
      .catch(err => toast({ title: (err as Error).message, variant: "destructive" }))
      .finally(() => setLoading(false));
  }, [mese, toast]);

  function toggleZona(k: string) {
    setOpenZone(prev => {
      const next = new Set(prev);
      next.has(k) ? next.delete(k) : next.add(k);
      return next;
    });
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-secondary">
            <Route className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Giro tecnico</h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Pianificazione interventi raggruppati per zona — {meseLabel(mese)}
            </p>
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Mese di riferimento</label>
          <Input
            type="month"
            value={mese}
            onChange={e => setMese(e.target.value || meseCorrente())}
            className="h-9 w-44"
            data-testid="input-mese-giro"
          />
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-3 gap-3 mb-5">
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Zone</p>
            <p className="text-2xl font-bold mt-1">{data.totaleZone}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Clienti</p>
            <p className="text-2xl font-bold mt-1">{data.totaleClienti}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Presidi</p>
            <p className="text-2xl font-bold mt-1">{data.totalePresidi}</p>
          </CardContent></Card>
        </div>
      )}

      {loading && (
        <div className="space-y-2">
          {[1, 2, 3].map(i => <div key={i} className="h-20 bg-muted animate-pulse rounded-lg" />)}
        </div>
      )}

      {!loading && data && data.zone.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Route className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="font-medium text-muted-foreground">Nessuna scadenza nel mese selezionato</p>
          <p className="text-xs text-muted-foreground mt-1">
            Le zone si formano automaticamente dai presidi con scadenza in {meseLabel(mese)}.
          </p>
        </div>
      )}

      <div className="space-y-3">
        <AnimatePresence>
          {data?.zone.map((z, idx) => {
            const isOpen = openZone.has(z.chiave);
            return (
              <motion.div
                key={z.chiave}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.15, delay: idx * 0.03 }}
              >
                <Card>
                  <CardHeader className="pb-3 cursor-pointer hover:bg-accent/30 transition-colors" onClick={() => toggleZona(z.chiave)} data-testid={`zona-${z.chiave}`}>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 text-primary shrink-0">
                        <span className="font-bold text-sm">{idx + 1}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                          <MapPin className="w-4 h-4 shrink-0" />
                          {z.cap && <span className="font-mono text-xs text-muted-foreground">{z.cap}</span>}
                          <span>{z.comune}</span>
                        </CardTitle>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                          <span className="flex items-center gap-1"><Building2 className="w-3 h-3" />{z.nClienti} clienti</span>
                          <span className="flex items-center gap-1"><Shield className="w-3 h-3" />{z.nPresidi} presidi</span>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />~{fmtMin(z.stimaMinuti)}</span>
                        </div>
                      </div>
                      <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`} />
                    </div>
                  </CardHeader>
                  {isOpen && (
                    <CardContent className="pt-0 space-y-3">
                      {z.clienti.map(cli => (
                        <div key={cli.clienteId} className="border border-border rounded-lg p-3 bg-card">
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="min-w-0 flex-1">
                              <Link href={`/clienti/${cli.clienteId}`}>
                                <span className="font-medium text-sm hover:underline cursor-pointer truncate block">{cli.ragioneSociale}</span>
                              </Link>
                              <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground flex-wrap">
                                {cli.indirizzo && <span className="truncate">{cli.indirizzo}</span>}
                                {cli.referente && <span className="flex items-center gap-1"><User className="w-3 h-3" />{cli.referente}</span>}
                                {cli.telefono && <a href={`tel:${cli.telefono}`} className="flex items-center gap-1 hover:text-foreground" onClick={e => e.stopPropagation()}><Phone className="w-3 h-3" />{cli.telefono}</a>}
                              </div>
                            </div>
                            <Badge variant="outline" className="shrink-0">{cli.presidi.length}</Badge>
                          </div>
                          <div className="space-y-1 mt-2">
                            {cli.presidi.map(p => (
                              <Link href={`/presidi/${p.id}`} key={p.id}>
                                <div className="flex items-center gap-2 px-2 py-1.5 rounded text-xs hover:bg-accent/50 transition-colors cursor-pointer">
                                  <Badge variant="outline" className="font-mono text-[10px] shrink-0">{p.tipo}</Badge>
                                  <span className="font-medium font-mono shrink-0">{p.codice}</span>
                                  <span className="text-muted-foreground truncate flex-1">{tipoPresidioLabel[p.tipo as keyof typeof tipoPresidioLabel] ?? p.tipo}{p.ubicazione && ` — ${p.ubicazione}`}</span>
                                  <span className="text-muted-foreground shrink-0">{formatDateIT(p.prossimaScadenza)}</span>
                                </div>
                              </Link>
                            ))}
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
