import { useEffect, useState } from "react";
import { confirmDelete } from "@/lib/confirmDelete";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Receipt, Search, ChevronRight, Trash2 } from "lucide-react";
import { api, type PreventivoListItem, type Cliente } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

function fmtEuro(v: string | number): string {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? `€ ${n.toFixed(2)}` : "—";
}

const STATO_BADGE: Record<string, "default" | "outline" | "secondary" | "destructive"> = {
  bozza: "secondary",
  inviato: "outline",
  accettato: "default",
  rifiutato: "destructive",
};

const STATO_LABEL: Record<string, string> = {
  bozza: "Bozza", inviato: "Inviato", accettato: "Accettato", rifiutato: "Rifiutato",
};

export default function PreventiviPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<PreventivoListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);

  function reload() {
    setLoading(true);
    api.preventivi.list()
      .then(setItems)
      .catch(err => toast({ title: (err as Error).message, variant: "destructive" }))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  const filtered = items.filter(p => {
    const q = search.toLowerCase();
    return !q ||
      p.numero.toLowerCase().includes(q) ||
      p.ragioneSociale.toLowerCase().includes(q) ||
      p.oggetto.toLowerCase().includes(q);
  });

  async function handleDelete(p: PreventivoListItem, e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    if (!confirmDelete(`Eliminare il preventivo ${p.numero}?`)) return;
    try {
      await api.preventivi.delete(p.id);
      setItems(prev => prev.filter(x => x.id !== p.id));
      toast({ title: "Preventivo eliminato" });
    } catch (err) {
      toast({ title: (err as Error).message, variant: "destructive" });
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-secondary">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Preventivi</h1>
            <p className="text-muted-foreground text-sm mt-0.5">{items.length} preventivi totali</p>
          </div>
        </div>
        <Button onClick={() => setShowNew(true)} data-testid="button-new-preventivo">
          <Plus className="w-4 h-4 mr-2" />Nuovo preventivo
        </Button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Cerca per numero, cliente o oggetto..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} data-testid="input-search-preventivi" />
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map(i => <div key={i} className="h-16 bg-muted animate-pulse rounded-lg" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Receipt className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="font-medium text-muted-foreground">{search ? "Nessun preventivo trovato" : "Nessun preventivo emesso"}</p>
          <p className="text-xs text-muted-foreground mt-1">I preventivi possono essere creati manualmente o generati automaticamente dalle anomalie di una scheda.</p>
        </div>
      ) : (
        <motion.div className="space-y-1" initial="hidden" animate="show">
          <AnimatePresence>
            {filtered.map(p => (
              <motion.div key={p.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                <Link href={`/preventivi/${p.id}`}>
                  <Card className="hover:bg-accent/30 transition-colors cursor-pointer group" data-testid={`row-preventivo-${p.id}`}>
                    <CardContent className="flex items-center gap-4 p-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-semibold text-sm">{p.numero}</span>
                          <Badge variant={STATO_BADGE[p.stato] || "secondary"} className="text-xs">{STATO_LABEL[p.stato] || p.stato}</Badge>
                          <span className="text-xs text-muted-foreground">{formatDateIT(p.data)}</span>
                        </div>
                        <p className="text-sm font-medium truncate mt-0.5">{p.ragioneSociale}</p>
                        <p className="text-xs text-muted-foreground truncate">{p.oggetto}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-semibold">{fmtEuro(p.totaleFinale)}</p>
                        <p className="text-xs text-muted-foreground">IVA inclusa</p>
                      </div>
                      <button onClick={(e) => handleDelete(p, e)} className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/10 hover:text-destructive" data-testid={`button-delete-preventivo-${p.id}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      <NewPreventivoDialog open={showNew} onClose={() => setShowNew(false)} onCreated={reload} />
    </div>
  );
}

function NewPreventivoDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { toast } = useToast();
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    clienteId: "",
    oggetto: "Preventivo manutenzione antincendio",
    note: "",
    iva: "22",
  });

  useEffect(() => {
    if (open) api.clienti.list().then(setClienti).catch(() => {});
  }, [open]);

  async function handleSave() {
    if (!form.clienteId) {
      toast({ title: "Seleziona un cliente", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const created = await api.preventivi.create({
        clienteId: form.clienteId,
        oggetto: form.oggetto,
        note: form.note,
        iva: form.iva,
        voci: [],
      });
      onCreated();
      toast({ title: `Preventivo ${created.numero} creato` });
      onClose();
      // Naviga immediatamente al detail
      window.location.assign(`${import.meta.env.BASE_URL}preventivi/${created.id}`.replace(/\/+/g, "/"));
    } catch (err) {
      toast({ title: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Nuovo preventivo</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1">
            <Label>Cliente *</Label>
            <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.clienteId} onChange={e => setForm(f => ({ ...f, clienteId: e.target.value }))} data-testid="select-cliente">
              <option value="">Seleziona cliente...</option>
              {clienti.map(c => <option key={c.id} value={c.id}>{c.ragioneSociale}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>Oggetto</Label>
            <Input value={form.oggetto} onChange={e => setForm(f => ({ ...f, oggetto: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <Label>IVA %</Label>
            <Input type="number" step="0.01" value={form.iva} onChange={e => setForm(f => ({ ...f, iva: e.target.value }))} className="w-24" />
          </div>
          <div className="space-y-1">
            <Label>Note</Label>
            <textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
          </div>
          <p className="text-xs text-muted-foreground">Le voci si aggiungono dalla pagina di dettaglio.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annulla</Button>
          <Button onClick={handleSave} disabled={saving || !form.clienteId} data-testid="button-save-preventivo">{saving ? "Creo..." : "Crea preventivo"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
