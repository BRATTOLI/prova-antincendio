import { useEffect, useState } from "react";
import { confirmDelete } from "@/lib/confirmDelete";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Plus, ClipboardList, Trash2 } from "lucide-react";
import { api, type SchedaManutenzione } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

export default function SchedePage() {
  const [schede, setSchede] = useState<SchedaManutenzione[]>([]);
  const [search, setSearch] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    api.schede.list().then(setSchede).catch(() => {});
  }, []);

  const filtered = schede.filter(s =>
    !search ||
    (s.clienteNome || "").toLowerCase().includes(search.toLowerCase()) ||
    s.tecnico.toLowerCase().includes(search.toLowerCase()) ||
    (s.tipoScheda || "").toLowerCase().includes(search.toLowerCase())
  );

  async function handleDelete(id: number, e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    if (!confirmDelete("Eliminare questa scheda e tutti gli interventi associati?")) return;
    try {
      await api.schede.delete(id);
      setSchede(prev => prev.filter(s => s.id !== id));
      toast({ title: "Scheda eliminata" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold">Schede di manutenzione</h1>
          <p className="text-muted-foreground text-sm mt-0.5">{schede.length} schede totali</p>
        </div>
        <Link href="/schede/nuova">
          <Button data-testid="button-nuova-scheda"><Plus className="w-4 h-4 mr-2" />Nuova scheda</Button>
        </Link>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Cerca per cliente, tecnico, tipo..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} data-testid="input-search-schede" />
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ClipboardList className="w-12 h-12 text-muted-foreground/30 mb-3" />
          <p className="font-medium text-muted-foreground">{search ? "Nessuna scheda trovata" : "Nessuna scheda registrata"}</p>
          {!search && (
            <Link href="/schede/nuova">
              <Button variant="outline" className="mt-3"><Plus className="w-4 h-4 mr-2" />Crea la prima scheda</Button>
            </Link>
          )}
        </div>
      ) : (
        <motion.div className="space-y-1" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.02 } } }}>
          <AnimatePresence>
            {filtered.map(s => (
              <motion.div key={s.id} variants={{ hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0 } }} exit={{ opacity: 0 }} data-testid={`row-scheda-${s.id}`}>
                <Link href={`/schede/${s.id}`}>
                  <div className="flex items-center gap-4 p-4 bg-card border border-card-border rounded-lg hover:bg-accent/50 transition-colors cursor-pointer group">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-secondary shrink-0">
                      <ClipboardList className="w-5 h-5 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium truncate">{s.clienteNome || "—"}</span>
                        <Badge variant="outline" className="text-xs">{s.tipoScheda || "Manutenzione"}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {s.tecnico} &mdash; {s.numeroInterventi} interventi
                        {s.operazione && ` &mdash; ${s.operazione}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-medium">{formatDateIT(s.data)}</p>
                    </div>
                    <button onClick={(e) => handleDelete(s.id, e)} className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-destructive/10 hover:text-destructive transition-all" data-testid={`button-delete-scheda-${s.id}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Link>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
