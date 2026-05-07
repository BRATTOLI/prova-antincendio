import { useEffect, useState } from "react";
import { confirmDelete } from "@/lib/confirmDelete";
import { Plus, Search, Trash2, Edit2, Check, X, Package } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { api, type Ricambio, TIPI_PRESIDIO } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const CATEGORIE = ["GEN", ...TIPI_PRESIDIO] as const;

function fmtEuro(v: string | number): string {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? `€ ${n.toFixed(2)}` : "—";
}

export default function RicambiPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Ricambio[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState<string>("");
  const [editId, setEditId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Partial<Ricambio>>({});

  function reload() {
    setLoading(true);
    api.ricambi.list()
      .then(setItems)
      .catch(err => toast({ title: (err as Error).message, variant: "destructive" }))
      .finally(() => setLoading(false));
  }

  useEffect(reload, []);

  const filtered = items.filter(r => {
    const q = search.toLowerCase();
    const matchSearch = !q ||
      r.codice.toLowerCase().includes(q) ||
      r.descrizione.toLowerCase().includes(q);
    const matchCat = !filterCat || r.categoria === filterCat;
    return matchSearch && matchCat;
  });

  async function handleDelete(r: Ricambio) {
    if (!confirmDelete(`Eliminare il ricambio "${r.codice}"?`)) return;
    try {
      await api.ricambi.delete(r.id);
      setItems(prev => prev.filter(x => x.id !== r.id));
      toast({ title: "Ricambio eliminato" });
    } catch (err) {
      toast({ title: (err as Error).message, variant: "destructive" });
    }
  }

  async function saveEdit() {
    if (editId == null) return;
    try {
      const updated = await api.ricambi.update(editId, editForm);
      setItems(prev => prev.map(x => x.id === editId ? updated : x));
      setEditId(null);
      toast({ title: "Ricambio aggiornato" });
    } catch (err) {
      toast({ title: (err as Error).message, variant: "destructive" });
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-secondary">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Listino ricambi</h1>
            <p className="text-muted-foreground text-sm mt-0.5">{items.length} voci totali</p>
          </div>
        </div>
        <Button onClick={() => setShowNew(true)} data-testid="button-new-ricambio">
          <Plus className="w-4 h-4 mr-2" />Nuovo ricambio
        </Button>
      </div>

      <div className="flex gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cerca per codice o descrizione..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} data-testid="input-search-ricambi" />
        </div>
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={filterCat} onChange={e => setFilterCat(e.target.value)} data-testid="select-categoria-filter">
          <option value="">Tutte le categorie</option>
          {CATEGORIE.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map(i => <div key={i} className="h-14 bg-muted animate-pulse rounded-lg" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Package className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="font-medium text-muted-foreground">{search || filterCat ? "Nessun ricambio trovato" : "Nessun ricambio in listino"}</p>
          <p className="text-xs text-muted-foreground mt-1">Aggiungi voci al listino per generare preventivi automatici dalle anomalie.</p>
        </div>
      ) : (
        <Card><CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Codice</th>
                <th className="text-left px-4 py-2 font-medium">Descrizione</th>
                <th className="text-left px-4 py-2 font-medium">Cat.</th>
                <th className="text-left px-4 py-2 font-medium">Unità</th>
                <th className="text-right px-4 py-2 font-medium">Prezzo</th>
                <th className="text-center px-4 py-2 font-medium">Attivo</th>
                <th className="px-2 py-2 w-20"></th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {filtered.map(r => {
                  const isEdit = editId === r.id;
                  return (
                    <motion.tr key={r.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-t border-border" data-testid={`row-ricambio-${r.id}`}>
                      <td className="px-4 py-2 font-mono">
                        {isEdit ? <Input value={editForm.codice || ""} onChange={e => setEditForm(f => ({ ...f, codice: e.target.value }))} className="h-7 text-xs" /> : r.codice}
                      </td>
                      <td className="px-4 py-2">
                        {isEdit ? <Input value={editForm.descrizione || ""} onChange={e => setEditForm(f => ({ ...f, descrizione: e.target.value }))} className="h-7 text-xs" /> : r.descrizione}
                      </td>
                      <td className="px-4 py-2">
                        {isEdit ? (
                          <select className="h-7 rounded-md border border-input bg-background px-2 text-xs" value={editForm.categoria || "GEN"} onChange={e => setEditForm(f => ({ ...f, categoria: e.target.value }))}>
                            {CATEGORIE.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                        ) : <Badge variant="outline" className="font-mono text-[10px]">{r.categoria}</Badge>}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {isEdit ? <Input value={editForm.unita || "pz"} onChange={e => setEditForm(f => ({ ...f, unita: e.target.value }))} className="h-7 text-xs w-16" /> : r.unita}
                      </td>
                      <td className="px-4 py-2 text-right font-mono">
                        {isEdit ? <Input type="number" step="0.01" value={editForm.prezzoUnitario || "0"} onChange={e => setEditForm(f => ({ ...f, prezzoUnitario: e.target.value }))} className="h-7 text-xs w-24 text-right" /> : fmtEuro(r.prezzoUnitario)}
                      </td>
                      <td className="px-4 py-2 text-center">
                        {isEdit ? (
                          <input type="checkbox" checked={editForm.attivo === "1"} onChange={e => setEditForm(f => ({ ...f, attivo: e.target.checked ? "1" : "0" }))} />
                        ) : (
                          r.attivo === "1" ? <Badge variant="outline" className="text-emerald-600 border-emerald-600">SI</Badge> : <Badge variant="outline" className="text-muted-foreground">NO</Badge>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-1 justify-end">
                          {isEdit ? (
                            <>
                              <button onClick={saveEdit} className="p-1.5 rounded hover:bg-emerald-500/10 text-emerald-600" data-testid={`button-save-edit-${r.id}`}><Check className="w-3.5 h-3.5" /></button>
                              <button onClick={() => setEditId(null)} className="p-1.5 rounded hover:bg-muted"><X className="w-3.5 h-3.5" /></button>
                            </>
                          ) : (
                            <>
                              <button onClick={() => { setEditId(r.id); setEditForm(r); }} className="p-1.5 rounded hover:bg-accent" data-testid={`button-edit-ricambio-${r.id}`}><Edit2 className="w-3.5 h-3.5" /></button>
                              <button onClick={() => handleDelete(r)} className="p-1.5 rounded hover:bg-destructive/10 hover:text-destructive" data-testid={`button-delete-ricambio-${r.id}`}><Trash2 className="w-3.5 h-3.5" /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </CardContent></Card>
      )}

      <NewRicambioDialog open={showNew} onClose={() => setShowNew(false)} onCreated={r => setItems(prev => [...prev, r])} />
    </div>
  );
}

function NewRicambioDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (r: Ricambio) => void }) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    codice: "", descrizione: "", unita: "pz", categoria: "GEN", prezzoUnitario: "0", attivo: "1",
  });

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function handleSave() {
    if (!form.codice.trim() || !form.descrizione.trim()) {
      toast({ title: "Codice e descrizione obbligatori", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const created = await api.ricambi.create(form);
      onCreated(created);
      toast({ title: "Ricambio aggiunto" });
      onClose();
      setForm({ codice: "", descrizione: "", unita: "pz", categoria: "GEN", prezzoUnitario: "0", attivo: "1" });
    } catch (err) {
      toast({ title: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Nuovo ricambio</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3 py-2">
          <div className="space-y-1"><Label>Codice *</Label><Input value={form.codice} onChange={e => set("codice", e.target.value)} placeholder="EST-RIC-6KG" data-testid="input-codice" /></div>
          <div className="space-y-1"><Label>Categoria</Label>
            <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.categoria} onChange={e => set("categoria", e.target.value)}>
              {CATEGORIE.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="col-span-2 space-y-1"><Label>Descrizione *</Label><Input value={form.descrizione} onChange={e => set("descrizione", e.target.value)} placeholder="Ricarica estintore polvere 6kg" data-testid="input-descrizione" /></div>
          <div className="space-y-1"><Label>Unità</Label><Input value={form.unita} onChange={e => set("unita", e.target.value)} placeholder="pz" /></div>
          <div className="space-y-1"><Label>Prezzo unitario €</Label><Input type="number" step="0.01" value={form.prezzoUnitario} onChange={e => set("prezzoUnitario", e.target.value)} data-testid="input-prezzo" /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annulla</Button>
          <Button onClick={handleSave} disabled={saving} data-testid="button-save-ricambio">{saving ? "Salvo..." : "Salva"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
