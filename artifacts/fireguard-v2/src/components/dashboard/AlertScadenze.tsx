import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { api, type Presidio, type Cliente } from "@/lib/api";
import { scadenzaLevel, scadenzaBadgeStyle, mesiAllaScadenza, fineVitaDate, ANNI_VITA } from "@/lib/dateUtils";

const ICONA_TIPO: Record<string, string> = { EST: "🧯", MAN: "🔌", NSP: "🌀" };
const NOME_TIPO: Record<string, string> = { EST: "Estintore", MAN: "Manichetta", NSP: "Naspo" };

type Riga = { p: Presidio; fineVita: string; lvl: number };

export default function AlertScadenze() {
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [clienti, setClienti] = useState<Cliente[]>([]);

  useEffect(() => {
    Promise.all([api.presidi.list(), api.clienti.list()])
      .then(([p, c]) => { setPresidi(p); setClienti(c); })
      .catch(() => {});
  }, []);

  const { fuoriVita, anno } = useMemo(() => {
    const fv: Riga[] = [];
    const an: Riga[] = [];
    for (const p of presidi) {
      if (!ANNI_VITA[p.tipo]) continue;
      const fineVita = fineVitaDate(p.tipo, p.annoProduzione);
      if (!fineVita) continue;
      const lvl = scadenzaLevel(fineVita);
      if (lvl === 0) fv.push({ p, fineVita, lvl });
      else if (lvl >= 1 && lvl <= 5) an.push({ p, fineVita, lvl });
    }
    an.sort((a, b) => a.fineVita.localeCompare(b.fineVita));
    return { fuoriVita: fv, anno: an };
  }, [presidi]);

  if (fuoriVita.length === 0 && anno.length === 0) return null;

  const nomeCliente = (id: string) => clienti.find(x => x.id === id)?.ragioneSociale || "—";

  return (
    <div className="space-y-3 mb-6">
      {fuoriVita.length > 0 && (
        <div className="rounded-lg border-2 px-4 py-3 flex items-start gap-3" style={{ background: "#fef2f2", borderColor: "#7f1d1d" }}>
          <div className="text-2xl">💀</div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm" style={{ color: "#7f1d1d" }}>
              {fuoriVita.length} {fuoriVita.length === 1 ? "presidio fuori vita utile" : "presidi fuori vita utile"} — sostituzione obbligatoria
            </div>
            <div className="text-xs mt-1" style={{ color: "#7f1d1d" }}>
              {fuoriVita.slice(0, 5).map(r => `${ICONA_TIPO[r.p.tipo]} ${r.p.codice} (${r.p.annoProduzione}) ${nomeCliente(r.p.clienteId)}`).join(" | ")}
              {fuoriVita.length > 5 && ` … e altri ${fuoriVita.length - 5}`}
            </div>
          </div>
          <Link href="/presidi">
            <span className="text-xs font-bold px-3 py-1.5 rounded-md cursor-pointer shrink-0" style={{ background: "#7f1d1d", color: "#fff" }}>
              Vedi presidi →
            </span>
          </Link>
        </div>
      )}

      {anno.length > 0 && (
        <div className="rounded-lg border-2 px-4 py-3" style={{ background: "#fffbeb", borderColor: "#d97706" }}>
          <div className="flex items-start gap-3">
            <div className="text-2xl">⏰</div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm" style={{ color: "#7c2d12" }}>
                {anno.length} {anno.length === 1 ? "presidio a fine vita" : "presidi a fine vita"} entro 12 mesi — programma la sostituzione
              </div>
              <div className="text-[11px] mt-1 text-muted-foreground">
                Estintori: 18 anni dalla produzione · Manichette/Naspi: 10 anni dalla produzione
              </div>
              <div className="text-xs mt-2 flex flex-wrap gap-1.5">
                {anno.slice(0, 14).map(({ p, fineVita }) => {
                  const st = scadenzaBadgeStyle(fineVita)!;
                  const m = mesiAllaScadenza(fineVita);
                  return (
                    <Link key={p.id} href={`/presidi/${p.id}`}>
                      <span
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer hover:scale-105 transition-transform"
                        style={{ background: st.bg, borderColor: st.border, color: st.text }}
                        title={`${NOME_TIPO[p.tipo]} ${p.codice} — ${nomeCliente(p.clienteId)} — prodotto ${p.annoProduzione} — fine vita ${p.annoProduzione! + ANNI_VITA[p.tipo]} (${m}m)`}
                      >
                        <span>{ICONA_TIPO[p.tipo]}</span>
                        <span>{p.codice}</span>
                        <span className="opacity-90">({m}m)</span>
                      </span>
                    </Link>
                  );
                })}
                {anno.length > 14 && (
                  <span className="inline-flex items-center px-2 py-1 text-[10px] text-muted-foreground">
                    … e altri {anno.length - 14}
                  </span>
                )}
              </div>
            </div>
            <Link href="/presidi">
              <span className="text-xs font-bold px-3 py-1.5 rounded-md cursor-pointer shrink-0" style={{ background: "#d97706", color: "#fff" }}>
                Vedi presidi →
              </span>
            </Link>
          </div>

          <div className="mt-3 pt-3 border-t border-amber-200/60 flex flex-wrap gap-2 text-[10px]">
            <span className="text-muted-foreground font-medium mr-1">Mesi alla fine vita:</span>
            {[
              { lbl: "≤1m", bg: "#dc2626", tx: "#fff" },
              { lbl: "≤3m", bg: "#ea580c", tx: "#fff" },
              { lbl: "≤6m", bg: "#f59e0b", tx: "#1f1300" },
              { lbl: "≤9m", bg: "#fbbf24", tx: "#1f1300" },
              { lbl: "≤12m", bg: "#fde047", tx: "#1f1300" },
            ].map(l => (
              <span key={l.lbl} className="px-1.5 py-0.5 rounded font-bold" style={{ background: l.bg, color: l.tx }}>{l.lbl}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
