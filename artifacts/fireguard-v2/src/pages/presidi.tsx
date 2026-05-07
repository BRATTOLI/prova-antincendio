import { useEffect, useState } from "react";
import { confirmDelete } from "@/lib/confirmDelete";
import { Link, useSearch } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Plus, Shield, Trash2 } from "lucide-react";
import { api, type Presidio, type Cliente, type TipoPresidio, tipoPresidioLabel, TIPI_PRESIDIO } from "@/lib/api";
import { formatDateIT, scadenzaStatus, scadenzaBadgeVariant, scadenzaLabel, scadenzaBadgeStyle } from "@/lib/dateUtils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

export default function PresidiPage() {
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [search, setSearch] = useState("");
  const [filterTipo, setFilterTipo] = useState("");
  const [filterStato, setFilterStato] = useState("");
  const [showNew, setShowNew] = useState(false);
  const { toast } = useToast();
  const searchStr = useSearch();
  const params = new URLSearchParams(searchStr);
  const clienteIdFilter = params.get("clienteId");

  useEffect(() => {
    api.presidi.list().then(setPresidi).catch(() => {});
    api.clienti.list().then(setClienti).catch(() => {});
  }, []);

  const filtered = presidi.filter(p => {
    const cliente = clienti.find(c => c.id === p.clienteId);
    const matchSearch = !search ||
      p.codice.toLowerCase().includes(search.toLowerCase()) ||
      p.ubicazione.toLowerCase().includes(search.toLowerCase()) ||
      p.matricola.toLowerCase().includes(search.toLowerCase()) ||
      (p.clienteNome || cliente?.ragioneSociale || "").toLowerCase().includes(search.toLowerCase());
    const matchTipo = !filterTipo || p.tipo === filterTipo;
    const matchCliente = !clienteIdFilter || p.clienteId === clienteIdFilter;
    const stato = scadenzaStatus(p.prossimaScadenza);
    const matchStato = !filterStato ||
      (filterStato === "scaduto" && stato === "scaduto") ||
      (filterStato === "urgente" && stato === "urgente") ||
      (filterStato === "ok" && (stato === "ok" || stato === "attenzione"));
    return matchSearch && matchTipo && matchCliente && matchStato;
  });

  async function handleDelete(id: number, codice: string, e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    if (!confirmDelete(`Eliminare il presidio ${codice}?\nTutte le sue schede e interventi saranno rimossi.`)) return;
    try {
      await api.presidi.delete(id);
      setPresidi(prev => prev.filter(p => p.id !== id));
      toast({ title: "Presidio eliminato" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold">Presidi</h1>
          <p className="text-muted-foreground text-sm mt-0.5">{presidi.length} presidi totali{clienteIdFilter ? ` (filtrati per cliente)` : ""}</p>
        </div>
        <Button onClick={() => setShowNew(true)} data-testid="button-new-presidio">
          <Plus className="w-4 h-4 mr-2" />Nuovo presidio
        </Button>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cerca per codice, ubicazione, matricola..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} data-testid="input-search-presidi" />
        </div>
        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={filterTipo} onChange={e => setFilterTipo(e.target.value)} data-testid="select-filter-tipo">
          <option value="">Tutti i tipi</option>
          {TIPI_PRESIDIO.map(t => <option key={t} value={t}>{t} — {tipoPresidioLabel[t]}</option>)}
        </select>
        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={filterStato} onChange={e => setFilterStato(e.target.value)} data-testid="select-filter-stato">
          <option value="">Tutti gli stati</option>
          <option value="scaduto">Scaduti</option>
          <option value="urgente">In scadenza 30gg</option>
          <option value="ok">Regolari</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Shield className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="font-medium text-muted-foreground">{search || filterTipo || filterStato ? "Nessun presidio trovato" : "Nessun presidio registrato"}</p>
          {!search && !filterTipo && !filterStato && <Button variant="outline" className="mt-3" onClick={() => setShowNew(true)}><Plus className="w-4 h-4 mr-2" />Aggiungi il primo presidio</Button>}
        </div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5">Codice / Tipo</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5 hidden sm:table-cell">Cliente</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5 hidden md:table-cell">Ubicazione</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5 hidden lg:table-cell">Matricola</th>
                <th className="text-left font-medium text-muted-foreground px-4 py-2.5">Scadenza</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <AnimatePresence>
                {filtered.map((p, i) => {
                  const cliente = clienti.find(c => c.id === p.clienteId);
                  const stato = scadenzaStatus(p.prossimaScadenza);
                  return (
                    <motion.tr key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i * 0.01, 0.3) }} className="group hover:bg-accent/30 transition-colors" data-testid={`row-presidio-${p.id}`}>
                      <td className="px-4 py-3">
                        <Link href={`/presidi/${p.id}`}>
                          <div className="cursor-pointer">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="font-mono text-xs">{p.tipo}</Badge>
                              <span className="font-medium">{p.codice}</span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">{tipoPresidioLabel[p.tipo]}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        <Link href={`/clienti/${p.clienteId}`}>
                          <span className="cursor-pointer hover:underline text-muted-foreground">{p.clienteNome || cliente?.ragioneSociale || "—"}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground hidden md:table-cell truncate max-w-xs">{p.ubicazione || "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground hidden lg:table-cell font-mono text-xs">{p.matricola || "—"}</td>
                      <td className="px-4 py-3">
                        <p className="text-xs text-muted-foreground">{formatDateIT(p.prossimaScadenza)}</p>
                        {p.prossimaScadenza && (() => {
                          const st = scadenzaBadgeStyle(p.prossimaScadenza);
                          return st ? (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border mt-0.5"
                              style={{ background: st.bg, borderColor: st.border, color: st.text }}
                              title={`${st.label} alla scadenza`}
                            >
                              <span>{st.icon}</span>{st.label}
                            </span>
                          ) : <Badge variant={scadenzaBadgeVariant(stato)} className="text-xs mt-0.5">{scadenzaLabel(stato)}</Badge>;
                        })()}
                      </td>
                      <td className="px-2 py-3">
                        <button onClick={(e) => handleDelete(p.id, p.codice, e)} className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/10 hover:text-destructive transition-all" data-testid={`button-delete-presidio-${p.id}`}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}

      <NewPresidioDialog open={showNew} onClose={() => setShowNew(false)} clienti={clienti} initialClienteId={clienteIdFilter} onCreated={p => setPresidi(prev => [...prev, p])} />
    </div>
  );
}

function NewPresidioDialog({ open, onClose, clienti, initialClienteId, onCreated }: { open: boolean; onClose: () => void; clienti: Cliente[]; initialClienteId: string | null; onCreated: (p: Presidio) => void }) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    codice: "", tipo: "EST" as TipoPresidio, clienteId: initialClienteId || "",
    ubicazione: "", matricola: "", costruttore: "",
    annoProduzione: "", annoVitaFine: "", annoRevisione: "", annoCollaudo: "",
    ultimaVerifica: "", prossimaScadenza: "",
    agenteEstinguente: "", pesoKg: "", note: "",
  });

  useEffect(() => {
    if (initialClienteId) setForm(f => ({ ...f, clienteId: initialClienteId }));
  }, [initialClienteId]);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm(f => {
      const updated = { ...f, [k]: v };
      if (k === "annoProduzione" && typeof v === "string" && v.length === 4) {
        const y = parseInt(v);
        if (!isNaN(y)) updated.annoVitaFine = String(y + 18);
      }
      return updated;
    });
  }

  async function handleSave() {
    if (!form.clienteId || !form.tipo) return;
    setSaving(true);
    try {
      const created = await api.presidi.create({
        codice: form.codice, tipo: form.tipo, clienteId: form.clienteId,
        ubicazione: form.ubicazione, matricola: form.matricola, costruttore: form.costruttore,
        annoProduzione: form.annoProduzione ? parseInt(form.annoProduzione) : null,
        annoVitaFine:   form.annoVitaFine   ? parseInt(form.annoVitaFine)   : null,
        annoRevisione:  form.annoRevisione  ? parseInt(form.annoRevisione)  : null,
        annoCollaudo:   form.annoCollaudo   ? parseInt(form.annoCollaudo)   : null,
        ultimaVerifica:    form.ultimaVerifica    || null,
        prossimaScadenza:  form.prossimaScadenza  || null,
        agenteEstinguente: form.agenteEstinguente,
        pesoKg: form.pesoKg, note: form.note,
      });
      onCreated(created);
      toast({ title: "Presidio aggiunto" });
      onClose();
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Nuovo presidio</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3 py-2">
          <div className="space-y-1"><Label>Tipo *</Label>
            <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.tipo} onChange={e => set("tipo", e.target.value as TipoPresidio)}>
              {TIPI_PRESIDIO.map(t => <option key={t} value={t}>{t} — {tipoPresidioLabel[t]}</option>)}
            </select>
          </div>
          <div className="space-y-1"><Label>Codice *</Label><Input value={form.codice} onChange={e => set("codice", e.target.value)} placeholder="EST-001" /></div>
          <div className="col-span-2 space-y-1"><Label>Cliente *</Label>
            <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.clienteId} onChange={e => set("clienteId", e.target.value)} data-testid="select-cliente">
              <option value="">Seleziona cliente...</option>
              {clienti.map(c => <option key={c.id} value={c.id}>{c.id} — {c.ragioneSociale}</option>)}
            </select>
          </div>
          <div className="col-span-2 space-y-1"><Label>Ubicazione</Label><Input value={form.ubicazione} onChange={e => set("ubicazione", e.target.value)} placeholder="Piano 2, uffici" /></div>
          <div className="space-y-1"><Label>Matricola</Label><Input value={form.matricola} onChange={e => set("matricola", e.target.value)} /></div>
          <div className="space-y-1"><Label>Costruttore</Label><Input value={form.costruttore} onChange={e => set("costruttore", e.target.value)} /></div>
          <div className="space-y-1"><Label>Anno produzione</Label><Input type="number" value={form.annoProduzione} onChange={e => set("annoProduzione", e.target.value)} /></div>
          <div className="space-y-1"><Label>Anno fine vita</Label><Input type="number" value={form.annoVitaFine} onChange={e => set("annoVitaFine", e.target.value)} /></div>
          <div className="space-y-1"><Label>Anno revisione</Label><Input type="number" value={form.annoRevisione} onChange={e => set("annoRevisione", e.target.value)} /></div>
          <div className="space-y-1"><Label>Anno collaudo</Label><Input type="number" value={form.annoCollaudo} onChange={e => set("annoCollaudo", e.target.value)} /></div>
          <div className="space-y-1"><Label>Ultima verifica</Label><Input type="date" value={form.ultimaVerifica} onChange={e => set("ultimaVerifica", e.target.value)} /></div>
          <div className="space-y-1"><Label>Prossima scadenza</Label><Input type="date" value={form.prossimaScadenza} onChange={e => set("prossimaScadenza", e.target.value)} /></div>
          {form.tipo === "EST" && (
            <>
              <div className="space-y-1"><Label>Agente estinguente</Label><Input value={form.agenteEstinguente} onChange={e => set("agenteEstinguente", e.target.value)} placeholder="Polvere, CO2, ..." /></div>
              <div className="space-y-1"><Label>Peso (kg)</Label><Input value={form.pesoKg} onChange={e => set("pesoKg", e.target.value)} placeholder="6" /></div>
            </>
          )}
          <div className="col-span-2 space-y-1"><Label>Note</Label><textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={form.note} onChange={e => set("note", e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annulla</Button>
          <Button onClick={handleSave} disabled={saving || !form.clienteId || !form.codice} data-testid="button-save-presidio">{saving ? "Salvataggio..." : "Salva"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
