import type { Cliente, Ditta, InterventoFoto, InterventoSnap, SchedaManutenzione, Tecnico } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";

interface Props {
  scheda: SchedaManutenzione;
  interventi: InterventoSnap[];
  cliente: Cliente | null;
  ditta: Ditta | null;
  tecnico: Tecnico | null;
  foto?: InterventoFoto[];
}

const TIPI_META: Record<string, { nome: string; icon: string; colore: string; norma: string }> = {
  EST: { nome: "ESTINTORI", icon: "🧯", colore: "#C0392B", norma: "UNI 9994-1:2024" },
  REI: { nome: "PORTE REI", icon: "🚪", colore: "#8B5E00", norma: "UNI EN 1634" },
  UES: { nome: "USCITE DI SICUREZZA", icon: "🚨", colore: "#1E7E34", norma: "UNI EN 179/1125" },
  IDR: { nome: "IDRANTI", icon: "🚿", colore: "#1A4F8A", norma: "UNI 10779" },
  NSP: { nome: "NASPI DN25", icon: "🌀", colore: "#0F6E56", norma: "UNI EN 671-1" },
  MAN: { nome: "MANICHETTE", icon: "🔌", colore: "#534AB7", norma: "UNI EN 14540" },
  GDP: { nome: "GRUPPO PRESSURIZZAZIONE", icon: "⚙️", colore: "#791F1F", norma: "UNI EN 12845" },
  SPK: { nome: "SPRINKLER", icon: "💧", colore: "#0C444C", norma: "UNI EN 12845" },
  EM:  { nome: "LUCI EMERGENZA", icon: "💡", colore: "#633806", norma: "UNI EN 50172" },
  PUL: { nome: "PULSANTI EMERGENZA", icon: "🔴", colore: "#A32D2D", norma: "UNI EN 54-11" },
  RIV: { nome: "RIVELATORI FUMO", icon: "💨", colore: "#3C3489", norma: "UNI EN 54-7" },
  RCA: { nome: "RIVELATORI CALORE", icon: "🌡️", colore: "#3B6D11", norma: "UNI EN 54-5" },
  CEN: { nome: "CENTRALE A.I.", icon: "🖥️", colore: "#042C53", norma: "UNI EN 54-2" },
  EFC: { nome: "EVACUATORI FUMO", icon: "🌬️", colore: "#712B13", norma: "UNI 9494-1" },
  SEG: { nome: "SEGNALETICA", icon: "🔰", colore: "#27500A", norma: "ISO 7010" },
  LIB: { nome: "MANUTENZIONE", icon: "📋", colore: "#444444", norma: "—" },
};

const ESITO_LABEL: Record<string, string> = {
  ok: "CONFORME", nc: "NON CONF.", nd: "N.V.", anom: "ANOMALIA", exp: "SCADUTO",
};
const ESITO_COLOR: Record<string, string> = {
  ok: "#1a7a3c", nc: "#9b1c1c", nd: "#856404", anom: "#856404", exp: "#9b1c1c",
};

const BLU = "#1A4F8A";
const ROSSO = "#C0392B";
const GIALLO_BG = "#FFF3CD";
const GIALLO_BORDER = "#ffc107";
const ROSSO_BG = "#FDECEA";
const ROSSO_BORDER = "#f5c6cb";

const DICHIARAZIONE_DEFAULT =
  "Il sottoscritto, in qualità di tecnico manutentore, dichiara di aver eseguito la manutenzione " +
  "dei presidi antincendio sopra elencati nel rispetto delle norme UNI di riferimento e secondo le " +
  "modalità previste dal D.M. 1° settembre 2021. Per i presidi non conformi è stata segnalata al " +
  "committente la necessità di intervento risolutivo. La presente dichiarazione è rilasciata ai " +
  "sensi e per gli effetti del D.M. 37/2008 e del D.M. 10/03/1998.";

const NOTA_BENE_DEFAULT =
  "Il presente documento certifica esclusivamente le operazioni di manutenzione effettuate alla " +
  "data odierna. Il committente è tenuto al rispetto del programma di manutenzione periodica e " +
  "alla pronta sostituzione/riparazione dei presidi non conformi. La ditta esecutrice declina " +
  "ogni responsabilità in caso di mancata osservanza delle prescrizioni indicate.";

function val(v: string | number | null | undefined, fb = "—"): string {
  if (v === null || v === undefined) return fb;
  const s = v.toString().trim();
  return s === "" ? fb : s;
}

/** Set di colonne per famiglia di presidio (combacia con HTML originale) */
type ColKey =
  | "agente" | "kg" | "costruttore" | "matricola" | "anno"
  | "tipoAtt" | "mann" | "rev" | "coll" | "vita" | "fineVita";

function colsForType(t: string): Set<ColKey> {
  switch (t) {
    // Estintori — colonne complete come HTML originale Brattoli
    case "EST":
      return new Set<ColKey>(["agente", "kg", "costruttore", "anno", "matricola",
                              "tipoAtt", "mann", "rev", "coll", "vita"]);
    // Reti idriche — costruttore + rev + coll (no agente)
    case "IDR":
    case "NSP":
    case "MAN":
    case "GDP":
    case "SPK":
      return new Set<ColKey>(["costruttore", "matricola", "anno", "mann", "rev", "coll"]);
    // Porte REI — costruttore + matricola + anno + fine vita
    case "REI":
      return new Set<ColKey>(["costruttore", "matricola", "anno", "mann", "fineVita"]);
    // Uscite di sicurezza
    case "UES":
      return new Set<ColKey>(["costruttore", "matricola", "mann"]);
    // Sistemi rivelazione + EM/PUL/SEG/EFC/LIB
    default:
      return new Set<ColKey>(["costruttore", "matricola", "anno", "mann"]);
  }
}

/** Riconosce un codice tipo presidio (EST, IDR, REI...) da una stringa libera.
 *  IMPORTANTE: il match per PAROLA CHIAVE va PRIMA del match per codice a 3 lettere,
 *  altrimenti stringhe come "Manutenzione semestrale — ESTINTORI" verrebbero
 *  classificate "MAN" (Manichette) per errore prendendo le prime 3 lettere.
 */
function tipoCodeDa(raw: string | null | undefined): string {
  const s = (raw || "").trim();
  if (!s) return "";
  const t = s.toLowerCase();

  // 1) Riconoscimento per parole chiave (priorità ALTA - più affidabile)
  if (t.includes("estint")) return "EST";
  if (t.includes("naspo")) return "NSP";
  if (t.includes("manichett")) return "MAN";
  if (t.includes("idrant")) return "IDR";
  if (t.includes("sprinkler")) return "SPK";
  if (t.includes("gruppo press")) return "GDP";
  if (t.includes("rei") || t.includes("porta tagliafuoco") || t.includes("porte tagliafuoco")) return "REI";
  if (t.includes("uscit")) return "UES";
  if (t.includes("emergen") || t.includes("illumin") || t.includes("luce")) return "EM";
  if (t.includes("pulsant")) return "PUL";
  if (t.includes("rivelat") && t.includes("calor")) return "RCA";
  if (t.includes("rivelat") || t.includes("fumo")) return "RIV";
  if (t.includes("central")) return "CEN";
  if (t.includes("evacuat")) return "EFC";
  if (t.includes("segnal")) return "SEG";

  // 2) Solo se la stringa è ESATTAMENTE un codice a 3 lettere (o seguito da
  //    spazio/separatore) la accettiamo come codice — evita falsi positivi.
  const up = s.toUpperCase();
  const codici = ["EST","IDR","NSP","MAN","GDP","SPK","REI","UES","EM","PUL","RIV","RCA","CEN","EFC","SEG","LIB"];
  for (const c of codici) {
    if (up === c) return c;
    if (up.startsWith(c + " ") || up.startsWith(c + "-") || up.startsWith(c + "_") || up.startsWith(c + ":")) return c;
  }
  return "";
}

/** Estrae "att.4.5" da operazioni tipo "Controllo periodico (att. 4.5)" */
function estraiTipoAtt(operazione?: string | null): string {
  if (!operazione) return "";
  const m = /att\.?\s*([0-9]+(?:\.[0-9]+)?)/i.exec(operazione);
  return m ? `att.${m[1]}` : "";
}

export default function SchedaPrint({ scheda, interventi, cliente, ditta, tecnico, foto = [] }: Props) {
  // Codice tipo per ciascun intervento (deduzione robusta dal presidioTipoSnap o codice)
  const tipiInterventi = interventi.map(i =>
    tipoCodeDa(i.presidioTipoSnap) || tipoCodeDa(i.presidioCodiceSnap) || "LIB"
  );
  const tipiUnici = Array.from(new Set(tipiInterventi.filter(t => t && t !== "LIB")));

  // Risolve il codice tipo del TITOLO (preferisce il valore salvato; fallback agli interventi)
  function risolviTipoKey(): string {
    const dallaScheda = tipoCodeDa(scheda.tipoScheda);
    if (dallaScheda) return dallaScheda;
    if (tipiUnici.length === 1) return tipiUnici[0];
    if (tipiUnici.length > 1) return "LIB"; // mista
    return "LIB";
  }
  const tipoKey = risolviTipoKey();
  const meta = TIPI_META[tipoKey] ?? TIPI_META.LIB;
  const norma = scheda.norma || meta.norma;

  // Colonne: unione delle colonne richieste da ogni tipologia presente negli interventi.
  // Così anche le schede miste o con tipo generico mostrano "Agente/Kg" se contengono estintori.
  const cols = new Set<ColKey>();
  const tipiPerColonne = tipiUnici.length > 0 ? tipiUnici : [tipoKey];
  for (const t of tipiPerColonne) {
    for (const c of colsForType(t)) cols.add(c);
  }
  // L'header tabella usa SEMPRE il blu istituzionale come nei PDF originali Brattoli
  const headerColor = BLU;

  const conta = { ok: 0, nc: 0, nd: 0, anom: 0, exp: 0, altro: 0 };
  for (const i of interventi) {
    const k = (i.esito || "nd") as keyof typeof conta;
    if (k in conta) (conta as Record<string, number>)[k]++;
    else conta.altro++;
  }

  const dichiarazione = val(scheda.testoDichiarazione, DICHIARAZIONE_DEFAULT);
  const notaBene = val(scheda.testoNotaBene, NOTA_BENE_DEFAULT);

  return (
    <div className="fg-print-root">
      {/* ─── HEADER DITTA ─── */}
      <div style={{ borderTop: `3px solid ${BLU}`, borderBottom: `3px solid ${BLU}`, padding: "8px 12px", marginBottom: 10, color: "#000" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: BLU, lineHeight: 1.1 }}>
          {val(ditta?.ragioneSociale, "3E di Brattoli Pasquale")}
        </div>
        <div style={{ fontSize: 9.5, marginTop: 2, color: "#222" }}>
          {val(ditta?.indirizzo, "Via Spagna 18/20 Z.A.")} — {val(ditta?.citta, "70032 BITONTO (BA)")}
          {ditta?.telefono ? <> — Tel. {ditta.telefono}</> : null}
          {ditta?.cellulare ? <> — Cell. {ditta.cellulare}</> : null}
          {ditta?.email ? <> — {ditta.email}</> : null}
        </div>
        <div style={{ fontSize: 9, marginTop: 1, color: "#444" }}>
          P.IVA/C.F. {val(ditta?.piva)} {ditta?.cciaa ? <>— CCIAA {ditta.cciaa}</> : null}
          {ditta?.dm37 ? <> — Abil. D.M. 37/08 {ditta.dm37}</> : null}
        </div>
      </div>

      {/* ─── TITOLO SCHEDA — banda rossa centrata come HTML originale ─── */}
      <div style={{
        border: `2px solid ${ROSSO}`,
        borderRadius: 4,
        textAlign: "center",
        padding: "5px 10px",
        marginBottom: 8,
        background: "#fff",
        position: "relative",
      }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: ROSSO, letterSpacing: 1 }}>
          {meta.icon} SCHEDA DI MANUTENZIONE {tipoKey === "LIB" ? "" : meta.nome}
        </div>
        <div style={{ fontSize: 9, color: "#666", marginTop: 1 }}>
          D.M. 1/9/2021 — Norma: <b>{norma}</b>
        </div>
        <div style={{
          position: "absolute", top: 4, right: 8,
          background: "#000", color: "#fff", fontSize: 9, fontWeight: 700,
          padding: "2px 8px", borderRadius: 3,
        }}>
          N° {scheda.id}
        </div>
      </div>

      {/* ─── DATI CLIENTE ─── */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10, marginBottom: 8 }}>
        <tbody>
          <tr>
            <td style={tdLabel}>Committente</td>
            <td style={tdVal} colSpan={3}><b>{val(cliente?.ragioneSociale, scheda.clienteNome ?? scheda.clienteId)}</b></td>
          </tr>
          <tr>
            <td style={tdLabel}>Indirizzo</td>
            <td style={tdVal}>{val(cliente?.indirizzo)}</td>
            <td style={tdLabel}>Comune</td>
            <td style={tdVal}>{val(cliente?.cap)} {val(cliente?.paese, "")}</td>
          </tr>
          <tr>
            <td style={tdLabel}>P.IVA / C.F.</td>
            <td style={tdVal}>{val(cliente?.piva)}</td>
            <td style={tdLabel}>Referente</td>
            <td style={tdVal}>{val(cliente?.referente)}{cliente?.telefono ? ` — Tel. ${cliente.telefono}` : ""}</td>
          </tr>
        </tbody>
      </table>

      {/* ─── TABELLA INTERVENTI (colonne dipendono dal tipo) ─── */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 9, marginBottom: 8 }}>
        <thead>
          <tr style={{ background: headerColor, color: "#fff" }}>
            <th style={th}>N°</th>
            <th style={th}>Cod.</th>
            <th style={th}>Ubicazione</th>
            {cols.has("agente")      && <th style={th}>Agente</th>}
            {cols.has("kg")          && <th style={th}>Kg</th>}
            {cols.has("costruttore") && <th style={th}>Costruttore</th>}
            {cols.has("anno")        && <th style={th}>Anno</th>}
            {cols.has("matricola")   && <th style={th}>Matricola</th>}
            {cols.has("tipoAtt")     && <th style={th}>Tipo att.</th>}
            {cols.has("mann")        && <th style={th}>Mann.</th>}
            <th style={th}>Pross. mann.</th>
            {cols.has("rev")         && <th style={th}>Rev.</th>}
            {cols.has("coll")        && <th style={th}>Coll.</th>}
            {cols.has("vita")        && <th style={th}>Vita</th>}
            {cols.has("fineVita")    && <th style={th}>Fine vita</th>}
            <th style={th}>Esito</th>
            <th style={th}>Note</th>
          </tr>
        </thead>
        <tbody>
          {interventi.map((i, idx) => {
            const ek = (i.esito || "nd").toLowerCase();
            const annoProd = i.annoProduzioneSnap;
            const vitaSnap = i.vitaSnap ? i.vitaSnap : (annoProd ? String(annoProd + 18) : "");
            const tipoAttCella = estraiTipoAtt(scheda.operazione);
            const zebra = idx % 2 === 1 ? { background: "#f5f8fc" } : undefined;
            return (
              <tr key={i.id} style={zebra}>
                <td style={td}>{i.numeroProgressivo}</td>
                <td style={{ ...td, fontWeight: 700, color: BLU }}>{val(i.presidioCodiceSnap)}</td>
                <td style={td}>{val(i.ubicazioneSnap)}</td>
                {cols.has("agente")      && <td style={td}>{val(i.agenteSnap)}</td>}
                {cols.has("kg")          && <td style={td}>{val(i.pesoSnap)}</td>}
                {cols.has("costruttore") && <td style={td}>{val(i.costruttoreSnap)}</td>}
                {cols.has("anno")        && <td style={td}>{annoProd ?? "—"}</td>}
                {cols.has("matricola")   && <td style={td}>{val(i.matricolaSnap)}</td>}
                {cols.has("tipoAtt")     && <td style={td}>{tipoAttCella || "—"}</td>}
                {cols.has("mann")        && <td style={td}>{formatDateIT(scheda.data)}</td>}
                <td style={td}>{formatDateIT(i.prossimaScadenza)}</td>
                {cols.has("rev")         && <td style={td}>{val(i.revEffettuataSnap)}</td>}
                {cols.has("coll")        && <td style={td}>{val(i.collaudoEffettuatoSnap)}</td>}
                {cols.has("vita")        && <td style={td}>{vitaSnap || "—"}</td>}
                {cols.has("fineVita")    && <td style={td}>{vitaSnap || "—"}</td>}
                <td style={{ ...td, fontWeight: 700, color: ESITO_COLOR[ek] || "#000" }}>
                  {ESITO_LABEL[ek] || (i.esito || "—").toUpperCase()}
                </td>
                <td style={{ ...td, fontSize: 8 }}>{val(i.note, "")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* ─── RIEPILOGO ESITI — 5 box larghi colorati come HTML originale Brattoli ─── */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10, marginBottom: 8 }}>
        <tbody>
          <tr>
            <td style={riepilogoLabel(BLU)}>Totale presidi verificati</td>
            <td style={riepilogoValue(BLU)}>{interventi.length}</td>
            <td style={riepilogoLabel("#1a7a3c")}>✓ Conformi</td>
            <td style={riepilogoValue("#1a7a3c")}>{conta.ok}</td>
            <td style={riepilogoLabel("#856404")}>⚠ Anomalie</td>
            <td style={riepilogoValue("#856404")}>{conta.anom}</td>
            <td style={riepilogoLabel("#9b1c1c")}>✗ Non conf.</td>
            <td style={riepilogoValue("#9b1c1c")}>{conta.nc}</td>
          </tr>
        </tbody>
      </table>

      {/* ─── NOTA BENE ─── */}
      <div style={{ border: `1.5px solid ${ROSSO_BORDER}`, background: ROSSO_BG, color: "#7B1C1C", borderRadius: 4, padding: "6px 10px", fontSize: 9, marginBottom: 6, lineHeight: 1.4, pageBreakInside: "avoid", breakInside: "avoid" }}>
        <b style={{ color: ROSSO }}>⚠ NOTA BENE — </b>
        {notaBene}
      </div>

      {/* ─── DICHIARAZIONE + FIRME (blocco unico, non spezzabile) ─── */}
      <div className="fg-firme-block" style={{ pageBreakInside: "avoid", breakInside: "avoid" }}>
      <div style={{ border: `1.5px solid ${GIALLO_BORDER}`, background: GIALLO_BG, color: "#664D00", borderRadius: 4, padding: "6px 10px", fontSize: 9, marginBottom: 10, lineHeight: 1.4, pageBreakInside: "avoid", breakInside: "avoid" }}>
        <b style={{ color: "#664D00" }}>📋 DICHIARAZIONE DI CONFORMITÀ — D.M. 1° settembre 2021 — </b>
        {dichiarazione}
      </div>

      {/* ─── FIRME ─── */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 9, marginTop: 10, pageBreakInside: "avoid", breakInside: "avoid" }}>
        <tbody style={{ pageBreakInside: "avoid", breakInside: "avoid" }}>
          <tr style={{ pageBreakInside: "avoid", breakInside: "avoid" }}>
            <td style={{ width: "50%", verticalAlign: "top", padding: "6px 10px", border: "1px solid #999" }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: BLU, marginBottom: 4 }}>TIMBRO E FIRMA TECNICO MANUTENTORE</div>
              <div style={{ minHeight: 90, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {ditta?.timbroBase64 ? (
                  <img src={ditta.timbroBase64} alt="Timbro" style={{ maxWidth: 180, maxHeight: 100, objectFit: "contain" }} />
                ) : (
                  <div style={{ height: 90 }} />
                )}
              </div>
              <div style={{ borderTop: "1px solid #555", marginTop: 4, paddingTop: 3, fontSize: 9, fontWeight: 700 }}>
                {val(scheda.tecnico)}
              </div>
              {tecnico?.qualifica ? (
                <div style={{ fontSize: 8, color: "#555" }}>{tecnico.qualifica}</div>
              ) : null}
              {tecnico?.abilitazioneDm37 ? (
                <div style={{ fontSize: 8, color: "#555" }}>Abil. D.M. 37/08: {tecnico.abilitazioneDm37}</div>
              ) : null}
            </td>
            <td style={{ width: "50%", verticalAlign: "top", padding: "6px 10px", border: "1px solid #999" }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: BLU, marginBottom: 4 }}>FIRMA COMMITTENTE / DELEGATO</div>
              <div style={{ minHeight: 90, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {scheda.firmaClienteBase64 ? (
                  <img src={scheda.firmaClienteBase64} alt="Firma cliente" style={{ maxWidth: "100%", maxHeight: 100, objectFit: "contain" }} />
                ) : (
                  <div style={{ height: 90 }} />
                )}
              </div>
              <div style={{ borderTop: "1px solid #555", marginTop: 4, paddingTop: 3, fontSize: 9, fontWeight: 700 }}>
                {val(scheda.firmataDal, val(cliente?.referente, "_____________________"))}
              </div>
              <div style={{ fontSize: 8, color: "#555" }}>
                per {val(cliente?.ragioneSociale, "")}
                {scheda.firmaClienteData ? ` — firmata il ${formatDateIT(scheda.firmaClienteData.slice(0, 10))}` : ""}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      </div>

      {foto.length > 0 && (() => {
        const interventoMap = new Map(interventi.map(i => [i.id, i]));
        const grouped = new Map<number, InterventoFoto[]>();
        for (const f of foto) {
          const arr = grouped.get(f.interventoId) ?? [];
          arr.push(f);
          grouped.set(f.interventoId, arr);
        }
        return (
          <div className="fg-print-foto" style={{ marginTop: 14, pageBreakBefore: "always" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: BLU, borderBottom: `2px solid ${BLU}`, paddingBottom: 3, marginBottom: 8 }}>
              📷 DOCUMENTAZIONE FOTOGRAFICA ANOMALIE
            </div>
            {Array.from(grouped.entries()).map(([interventoId, fotos]) => {
              const it = interventoMap.get(interventoId);
              return (
                <div key={interventoId} style={{ marginBottom: 12, pageBreakInside: "avoid" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, marginBottom: 4 }}>
                    Intervento #{it?.numeroProgressivo ?? "?"} — {val(it?.presidioCodiceSnap)} ({val(it?.presidioTipoSnap)})
                    {it?.ubicazioneSnap ? ` — ${it.ubicazioneSnap}` : ""}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                    {fotos.map(f => (
                      <div key={f.id} style={{ border: "1px solid #999", padding: 3, background: "#fafafa" }}>
                        <img src={f.base64} alt={f.descrizione || `Foto ${f.id}`} style={{ width: "100%", height: 140, objectFit: "cover", display: "block" }} />
                        {f.descrizione && (
                          <div style={{ fontSize: 8, padding: "2px 4px", color: "#333" }}>{f.descrizione}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      <div style={{ fontSize: 7.5, color: "#888", textAlign: "center", marginTop: 6 }}>
        Documento generato il {formatDateIT(new Date().toISOString().slice(0, 10))} — 3E Antincendio
      </div>
    </div>
  );
}

const th: React.CSSProperties = {
  border: "1px solid #555",
  padding: "3px 4px",
  textAlign: "left",
  fontWeight: 700,
  fontSize: 8.5,
};
const td: React.CSSProperties = {
  border: "1px solid #999",
  padding: "2px 4px",
  fontSize: 8.5,
  verticalAlign: "top",
};
const tdLabel: React.CSSProperties = {
  border: "1px solid #999",
  padding: "3px 6px",
  background: "#f0f0f0",
  fontWeight: 700,
  fontSize: 9,
  width: "12%",
};
const tdVal: React.CSSProperties = {
  border: "1px solid #999",
  padding: "3px 6px",
  fontSize: 9,
};

function riepilogoLabel(color: string): React.CSSProperties {
  return {
    background: color,
    color: "#fff",
    fontWeight: 700,
    fontSize: 10,
    padding: "6px 10px",
    border: `1px solid ${color}`,
    width: "12%",
    textAlign: "center",
  };
}

function riepilogoValue(color: string): React.CSSProperties {
  return {
    background: "#fff",
    color: color,
    fontWeight: 800,
    fontSize: 14,
    padding: "6px 10px",
    border: `1px solid ${color}`,
    width: "13%",
    textAlign: "center",
  };
}

function pillBadge(bg: string, color: string): React.CSSProperties {
  return {
    background: bg,
    color,
    border: `1px solid ${color}`,
    borderRadius: 10,
    padding: "2px 8px",
    fontSize: 9,
  };
}
