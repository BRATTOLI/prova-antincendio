import { useEffect, useMemo, useState } from "react";
import { Search, Eye, Trash2, X } from "lucide-react";
import { api, type SchedaManutenzione, type InterventoSnap, tipoSchedaInfo } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { confirmDelete } from "@/lib/confirmDelete";
import { useToast } from "@/hooks/use-toast";

const COLORI_TIPO: Record<string, { bg: string; col: string }> = {
  Estintori:           { bg: "#FDECEA", col: "#C0392B" },
  Idranti:             { bg: "#E7F6EC", col: "#1a7a3c" },
  "Porte REI":         { bg: "#FFF3CD", col: "#856404" },
  "Uscite Sicurezza":  { bg: "#E8F0FE", col: "#1A4F8A" },
  "Illum. Emergenza":  { bg: "#FFF9C4", col: "#9A6E00" },
  "Rivelatori Fumo":   { bg: "#F3E5F5", col: "#6A1B9A" },
  Evacuatori:          { bg: "#E0F7FA", col: "#00838F" },
  Segnaletica:         { bg: "#EAF3DE", col: "#27500A" },
  Mista:               { bg: "#eef2f7", col: "#334155" },
  Manutenzione:        { bg: "#eef2f7", col: "#334155" },
};

interface Props {
  open: boolean;
  clienteId: string;
  clienteNome: string;
  onClose: () => void;
}

function buildSchedaUrl(id: number, autoPrint: boolean): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  const prefix = base.endsWith("/") ? base : base + "/";
  return `${prefix}schede/${id}${autoPrint ? "?print=1" : ""}`;
}

export default function StoricoClienteDialog({ open, clienteId, clienteNome, onClose }: Props) {
  const { toast } = useToast();
  const [schede, setSchede] = useState<SchedaManutenzione[]>([]);
  const [interventiBySched, setInterventiBySched] = useState<Record<number, InterventoSnap[]>>({});
  const [search, setSearch] = useState("");
  const [filtroEsito, setFiltroEsito] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !clienteId) return;
    setLoading(true);
    api.schede.list()
      .then(async (all) => {
        const mie = all.filter(s => s.clienteId === clienteId);
        mie.sort((a, b) => (b.data || "").localeCompare(a.data || ""));
        setSchede(mie);
        // Carica gli interventi per ogni scheda (parallelo)
        const pairs = await Promise.all(
          mie.map(s => api.schede.get(s.id).then(r => [s.id, r.interventi] as [number, InterventoSnap[]]).catch(() => [s.id, [] as InterventoSnap[]] as [number, InterventoSnap[]]))
        );
        const map: Record<number, InterventoSnap[]> = {};
        for (const [id, ints] of pairs) map[id] = ints;
        setInterventiBySched(map);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, clienteId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schede.filter(s => {
      const ints = interventiBySched[s.id] || [];
      if (filtroEsito) {
        const has = ints.some(i => (i.esito || "") === filtroEsito);
        if (!has) return false;
      }
      if (!q) return true;
      if ((s.tipoScheda || "").toLowerCase().includes(q)) return true;
      if ((s.tecnico || "").toLowerCase().includes(q)) return true;
      if ((s.operazione || "").toLowerCase().includes(q)) return true;
      if (ints.some(i =>
        (i.presidioCodiceSnap || "").toLowerCase().includes(q) ||
        (i.presidioTipoSnap || "").toLowerCase().includes(q) ||
        (i.note || "").toLowerCase().includes(q)
      )) return true;
      return false;
    });
  }, [schede, interventiBySched, search, filtroEsito]);

  async function handleDelete(s: SchedaManutenzione) {
    if (!confirmDelete(`Eliminare la scheda "${s.tipoScheda}" del ${formatDateIT(s.data)}?\nVerranno rimossi anche tutti gli interventi associati.`)) return;
    try {
      await api.schede.delete(s.id);
      setSchede(prev => prev.filter(x => x.id !== s.id));
      toast({ title: "Scheda eliminata" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 bg-black/50 overflow-y-auto" onClick={onClose}>
      <div
        className="bg-card rounded-lg shadow-xl w-full max-w-4xl my-8 border border-card-border"
        onClick={e => e.stopPropagation()}
        data-testid="dialog-storico-cliente"
      >
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-base font-semibold">
            <span className="text-muted-foreground">Storico interventi —</span>{" "}
            <span className="text-foreground">{clienteNome}</span>
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-accent rounded" data-testid="button-close-storico">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-wrap gap-2 items-center border-b border-card-border">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Cerca presidio, tipo, note..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-input rounded-md bg-background"
              value={search}
              onChange={e => setSearch(e.target.value)}
              data-testid="input-search-storico"
            />
          </div>
          <select
            className="px-3 py-1.5 text-sm border border-input rounded-md bg-background"
            value={filtroEsito}
            onChange={e => setFiltroEsito(e.target.value)}
            data-testid="select-filtro-esito"
          >
            <option value="">Tutti gli esiti</option>
            <option value="ok">Conformi</option>
            <option value="exp">Anomalie</option>
            <option value="nc">Non conformi</option>
          </select>
        </div>

        <div className="p-4 max-h-[60vh] overflow-y-auto">
          {loading ? (
            <p className="text-center text-muted-foreground py-12 text-sm">Caricamento…</p>
          ) : filtered.length === 0 ? (
            <p className="text-center text-muted-foreground py-12 text-sm">Nessuna scheda di manutenzione trovata per questo cliente.</p>
          ) : (
            <div className="space-y-2">
              {filtered.map(s => {
                const ints = interventiBySched[s.id] || [];
                const tipo = tipoSchedaInfo(ints);
                const colori = COLORI_TIPO[tipo.label] ?? { bg: "#eef2f7", col: "#334155" };
                const nOk = ints.filter(i => i.esito === "ok").length;
                const nExp = ints.filter(i => i.esito === "exp").length;
                const nNc = ints.filter(i => i.esito === "nc").length;
                let badge: { label: string; bg: string; col: string };
                if (nNc > 0) badge = { label: `${nNc} N.C.`, bg: "#fde2e2", col: "#9b1c1c" };
                else if (nExp > 0) badge = { label: `${nExp} Anomalie`, bg: "#fff3cd", col: "#856404" };
                else badge = { label: "Tutti conformi", bg: "#dcfce7", col: "#166534" };

                return (
                  <div key={s.id} className="flex items-center gap-3 p-3 bg-card border border-card-border rounded-lg" data-testid={`row-scheda-storico-${s.id}`}>
                    <div
                      className="flex items-center justify-center w-10 h-10 rounded-lg shrink-0 text-lg"
                      style={{ background: colori.bg, color: colori.col }}
                    >
                      {tipo.emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm">
                        Scheda {tipo.label} — {formatDateIT(s.data)}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {ints.length} presidi
                        {s.operazione ? ` | ${s.operazione}` : ""}
                        {s.tecnico ? ` | ${s.tecnico}` : ""}
                      </p>
                    </div>
                    <span
                      className="px-2 py-0.5 text-xs rounded-md font-medium shrink-0"
                      style={{ background: badge.bg, color: badge.col }}
                    >
                      {badge.label}
                    </span>
                    <a
                      href={buildSchedaUrl(s.id, false)}
                      onClick={(e) => { e.preventDefault(); onClose(); window.location.assign(buildSchedaUrl(s.id, false)); }}
                      className="px-2 py-1 text-xs rounded border bg-[#e8f0fe] border-[#aac4f7] text-[#1a3f8a] hover:opacity-80 inline-flex items-center gap-1 shrink-0"
                      title="Apri scheda completa"
                      data-testid={`button-apri-scheda-${s.id}`}
                    >
                      <Eye className="w-3 h-3" /> Apri
                    </a>
                    <button
                      onClick={() => handleDelete(s)}
                      className="px-2 py-1 text-xs rounded border bg-[#fff0f0] border-[#f5c6cb] text-[#9b1c1c] hover:opacity-80 inline-flex items-center gap-1 shrink-0"
                      title="Elimina scheda"
                      data-testid={`button-delete-scheda-${s.id}`}
                    >
                      <Trash2 className="w-3 h-3" /> Elimina
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
