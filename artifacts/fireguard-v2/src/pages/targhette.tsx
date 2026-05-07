import { useEffect, useMemo, useState } from "react";
import { Tag, Search, Printer } from "lucide-react";
import { api, type Presidio, type Cliente, tipoPresidioLabel } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { DymoLabelDialog } from "@/components/dymo/DymoLabelDialog";

export default function TarghettePage() {
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [search, setSearch] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<string>("EST");
  const [aperto, setAperto] = useState<Presidio | null>(null);

  useEffect(() => {
    api.presidi.list().then(setPresidi).catch(() => {});
    api.clienti.list().then(setClienti).catch(() => {});
  }, []);

  const cliMap = useMemo(() => {
    const m = new Map<string, Cliente>();
    for (const c of clienti) m.set(c.id, c);
    return m;
  }, [clienti]);

  const tipiDisponibili = useMemo(() => {
    const set = new Set<string>();
    for (const p of presidi) set.add(p.tipo);
    return Array.from(set).sort();
  }, [presidi]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presidi.filter(p => {
      if (tipoFiltro && p.tipo !== tipoFiltro) return false;
      if (!q) return true;
      const cli = cliMap.get(p.clienteId);
      return (
        (p.codice || "").toLowerCase().includes(q) ||
        (p.ubicazione || "").toLowerCase().includes(q) ||
        (cli?.ragioneSociale || "").toLowerCase().includes(q)
      );
    });
  }, [presidi, cliMap, search, tipoFiltro]);

  return (
    <div className="p-6 w-full">
      <div className="flex items-start gap-3 mb-6">
        <div className="p-2.5 rounded-lg bg-[#fde2e2] text-[#9b1c1c]">
          <Tag className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold leading-tight">Targhette</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Stampa le targhette identificative per i presidi antincendio (formati Dymo 89×36, 54×25 e 4XL 104×159 mm).
            Al momento è disponibile la targhetta per gli <b>estintori</b>; le targhette specifiche per gli altri tipi di presidio verranno aggiunte in seguito.
          </p>
        </div>
      </div>

      <div className="bg-card border border-card-border rounded-lg p-4 mb-4">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Cerca codice, ubicazione, cliente..."
              className="pl-9"
              value={search}
              onChange={e => setSearch(e.target.value)}
              data-testid="input-search-targhette"
            />
          </div>
          <select
            className="px-3 py-2 text-sm border border-input rounded-md bg-background"
            value={tipoFiltro}
            onChange={e => setTipoFiltro(e.target.value)}
            data-testid="select-tipo-targhette"
          >
            <option value="">Tutti i tipi</option>
            {tipiDisponibili.map(t => (
              <option key={t} value={t}>{tipoPresidioLabel[t as keyof typeof tipoPresidioLabel] || t}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-card border border-card-border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left font-medium text-muted-foreground px-3 py-2 w-24">Codice</th>
              <th className="text-left font-medium text-muted-foreground px-3 py-2 w-20">Tipo</th>
              <th className="text-left font-medium text-muted-foreground px-3 py-2">Ubicazione</th>
              <th className="text-left font-medium text-muted-foreground px-3 py-2">Cliente</th>
              <th className="text-left font-medium text-muted-foreground px-3 py-2 w-40">Targhetta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-12 text-muted-foreground text-sm">Nessun presidio trovato.</td></tr>
            ) : filtered.map(p => {
              const cli = cliMap.get(p.clienteId);
              return (
                <tr key={p.id} className="hover:bg-accent/30" data-testid={`row-targhetta-${p.codice}`}>
                  <td className="px-3 py-2 font-mono text-xs font-bold">{p.codice}</td>
                  <td className="px-3 py-2"><span className="px-1.5 py-0.5 text-[10px] rounded border bg-muted">{p.tipo}</span></td>
                  <td className="px-3 py-2 text-muted-foreground truncate max-w-xs">{p.ubicazione || "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground truncate max-w-xs">{cli?.ragioneSociale || "—"}</td>
                  <td className="px-3 py-2">
                    <button
                      onClick={() => setAperto(p)}
                      className="px-2 py-1 text-xs rounded border bg-[#CC0000] text-white hover:opacity-90 inline-flex items-center gap-1"
                      data-testid={`button-stampa-targhetta-${p.codice}`}
                    >
                      <Printer className="w-3 h-3" /> Stampa targhetta
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <DymoLabelDialog
        presidio={aperto}
        open={!!aperto}
        onOpenChange={(v) => { if (!v) setAperto(null); }}
      />
    </div>
  );
}
