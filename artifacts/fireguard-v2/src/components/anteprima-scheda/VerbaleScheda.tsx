import { forwardRef } from "react";
import type { Cliente, Ditta, Presidio, Tecnico } from "@/lib/api";
import { formatDateIT } from "@/lib/dateUtils";
import { TIPI_PRESIDIO_INFO, OPERAZIONI_EST, type TipoOperazione } from "@/lib/normativa";

const ORO     = "#B8860B";
const ROSSO_S = "#7B1C1C";
const NERO_T  = "#1f1f1f";
const GRIGIO_BG = "#f3f1ec";

const TIPO_NOMI: Record<string, string> = {
  EST: "ESTINTORI", REI: "PORTE REI", UES: "USCITE DI SICUREZZA",
  IDR: "IDRANTI", NSP: "NASPI DN25", MAN: "MANICHETTE",
};

const ESITO_LABEL: Record<string, string> = {
  ok: "CONFORME", anom: "ANOMALIA", nc: "NON CONF.", nd: "N.V.",
};
const ESITO_COLOR: Record<string, string> = {
  ok: "#1a7a3c", anom: "#856404", nc: "#9b1c1c", nd: "#6b7280",
};

export interface RigaPreview {
  presidio: Presidio;
  ubicazione: string;
  agente: string;
  pesoKg: string;
  pesoTotaleKg: string;
  costruttore: string;
  annoProduzione: string;
  matricola: string;
  esito: string;
  note: string;
  prossimaScadenza: string;
  // Override manuali (se vuoti viene usato il calcolo automatico)
  revAnno?: string;
  collAnno?: string;
  vitaAnno?: string;
}

export interface VerbaleSchedaProps {
  ditta: Ditta | null;
  cliente: Cliente | null;
  tecnicoNome: string;
  tecnicoObj?: Tecnico | null;
  data: string;
  tipoOperazione: TipoOperazione;
  tipoPres: string;
  noteScheda?: string;
  notaBene: string;
  dichiarazione: string;
  righe: RigaPreview[];
  bozza?: boolean;
  // Firma cliente già acquisita (storico): se presenti, vengono renderizzate
  // nel riquadro "Firma per ricevuta verbale" al posto del placeholder.
  firmaClienteBase64?: string | null;
  firmataDal?: string | null;
  firmaClienteData?: string | null;
}

function val(v: string | number | null | undefined, fb = "—") {
  if (v === null || v === undefined) return fb;
  const s = String(v).trim();
  return s === "" ? fb : s;
}

function annoOrEmpty(v: string | number | null | undefined): number | null {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) && n > 1900 ? n : null;
}

// Calcoli scadenze per estintore — UNI 9994-1
// Revisione: ogni 5 anni · Collaudo: ogni 10 anni · Fine vita: 18 anni
function calcRev(anno: number | null): string {
  if (!anno) return "—";
  const oggi = new Date().getFullYear();
  const cicli = Math.floor((oggi - anno) / 5) + 1;
  return String(anno + cicli * 5);
}
function calcColl(anno: number | null): string {
  if (!anno) return "—";
  const oggi = new Date().getFullYear();
  const cicli = Math.floor((oggi - anno) / 10) + 1;
  return String(anno + cicli * 10);
}
function calcVita(anno: number | null): { anno: string; mesiResidui: number | null } {
  if (!anno) return { anno: "—", mesiResidui: null };
  const fineVita = anno + 18;
  const oggi = new Date();
  const finePiena = new Date(fineVita, 11, 31);
  const diffMs = finePiena.getTime() - oggi.getTime();
  const mesiResidui = Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24 * 30.4)));
  return { anno: String(fineVita), mesiResidui };
}

const NOTA_BENE_BLOCCHI = [
  {
    tit: "Ambito di intervento",
    txt: "La presente manutenzione si riferisce esclusivamente ai presidi sopra elencati oggetto del contratto. Qualsiasi altro dispositivo antincendio presente in loco (es. porte REI, idranti, naspi, maniglioni, lampade d'emergenza), se non esplicitamente inserito nel presente rapporto, non è stato oggetto di controllo e manutenzione da parte della scrivente ditta.",
  },
  {
    tit: "Criticità Altri Presidi",
    txt: "Si segnala che eventuali sistemi non elencati potrebbero risultare non conformi e privi della documentazione tecnica obbligatoria; il cui reperimento resta a carico esclusivo del Responsabile dell'Attività.",
  },
  {
    tit: "Assenza Registro e Referente",
    txt: "Al momento dell'intervento non è stato rinvenuto in loco il Registro Antincendio obbligatorio. Si attesta inoltre l'assenza del Responsabile o di personale delegato disponibile alla firma.",
  },
  {
    tit: "Obblighi",
    txt: "Il presente rapporto, inviato tramite canali telematici (PEC/E-mail), deve essere allegato al registro custodito in ufficio in attesa dell'installazione di un porta-registro in loco. La conformità (D.M. 1/9/2021) è garantita solo per le attrezzature con ESITO CONFORME sopra riportate.",
  },
  {
    tit: "Obblighi del Cliente",
    txt: "Resta a carico del Cliente l'obbligo di Sorveglianza Mensile (Punto 4.3 UNI 9994-1) e l'aggiornamento del Registro Antincendio. Il presente rapporto, inviato allegato alla fattura tramite sistema SDI/e-mail, si intende accettato integralmente in assenza di contestazioni scritte entro 5 giorni lavorativi. Ambiente: rifiuti gestiti secondo D.Lgs 152/06 (CER 160509 / 160505).",
  },
];

const VerbaleScheda = forwardRef<HTMLDivElement, VerbaleSchedaProps>(function VerbaleScheda(
  { ditta, cliente, tecnicoNome, tecnicoObj, data, tipoOperazione, tipoPres, noteScheda, notaBene, dichiarazione, righe, bozza, firmaClienteBase64, firmataDal, firmaClienteData },
  ref,
) {
  const tipoNome = TIPO_NOMI[tipoPres] ?? TIPI_PRESIDIO_INFO[tipoPres]?.nome ?? tipoPres;
  const norma    = TIPI_PRESIDIO_INFO[tipoPres]?.norma ?? "UNI 9994-1:2024";
  const opLabel  = OPERAZIONI_EST.find(o => o.codice === tipoOperazione)?.label ?? "Controllo periodico";

  const conta = { ok: 0, anom: 0, nc: 0, nd: 0 };
  for (const r of righe) {
    const k = (r.esito || "nd") as keyof typeof conta;
    if (k in conta) conta[k]++;
  }

  return (
    <div ref={ref} id="fg-verbale-print" style={{ fontFamily: "Calibri, Arial, sans-serif", color: NERO_T, fontSize: 10 }}>
      {/* HEADER DITTA — stile originale "3E Antincendio" oro */}
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 8 }}>
        <tbody>
          <tr>
            <td style={{ verticalAlign: "top", padding: 0, width: "60%" }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: ORO, letterSpacing: 0.3, lineHeight: 1.05 }}>
                {val(ditta?.ragioneSociale, "3E Antincendio")}
              </div>
              <div style={{ fontSize: 10, color: "#444", marginTop: 1, fontWeight: 600 }}>
                {val(ditta?.indirizzo, "3E di Brattoli Pasquale")}
              </div>
              <div style={{ fontSize: 9.5, marginTop: 1 }}>
                {val(ditta?.citta, "Via Spagna 18/20 Z.A. — 70032 BITONTO (BA)")}
              </div>
              <div style={{ fontSize: 9.5, marginTop: 1 }}>
                {ditta?.telefono ? <>Tel. {ditta.telefono}</> : <>Tel. 080/3741262</>}
                {ditta?.cellulare ? <> — Cell. {ditta.cellulare}</> : <> — Cell. 333 9297552</>}
              </div>
              {ditta?.email ? (
                <div style={{ fontSize: 9.5, marginTop: 1 }}>{ditta.email}</div>
              ) : (
                <div style={{ fontSize: 9.5, marginTop: 1 }}>3e-impianti@libero.it</div>
              )}
            </td>
            <td style={{ verticalAlign: "top", padding: 0, width: "40%", textAlign: "right", fontSize: 9.5 }}>
              <div><b>P.IVA</b>: {val(ditta?.piva, "03765980721")}</div>
              <div style={{ marginTop: 2 }}><b>CCIAA</b>: {val(ditta?.cciaa, "BRTPGL64R29A893S")}</div>
              <div style={{ marginTop: 2 }}><b>Data</b>: {formatDateIT(data)}</div>
            </td>
          </tr>
        </tbody>
      </table>

      {bozza && (
        <div style={{ background: "#000", color: "#fff", fontSize: 10, fontWeight: 700, padding: "3px 10px", borderRadius: 3, display: "inline-block", marginBottom: 6 }}>
          ANTEPRIMA · BOZZA
        </div>
      )}

      {/* TITOLO — il nome del tipo presidio (ESTINTORI, IDRANTI, ecc.)
          appare nel titolo per coerenza con la scheda salvata. */}
      <div style={{ borderTop: `2px solid ${NERO_T}`, borderBottom: `1px solid ${NERO_T}`, padding: "8px 0", textAlign: "center", marginBottom: 8 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: NERO_T, letterSpacing: 0.5 }}>
          SCHEDA DI MANUTENZIONE {tipoNome}
        </div>
        <div style={{ fontSize: 10, color: "#444", marginTop: 2 }}>
          Norma {norma} — D.M. 1° Settembre 2021 · Tipo presidio: <b>{tipoNome}</b> · Operazione: <b>att. {tipoOperazione}</b> ({opLabel})
        </div>
      </div>

      {/* DATI CLIENTE / TECNICO — 3 righe */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10, marginBottom: 8 }}>
        <tbody>
          <tr>
            <td style={tdLab}>Cliente</td>
            <td style={tdV}><b>{val(cliente?.ragioneSociale)}</b></td>
            <td style={tdLab}>Data manutenzione</td>
            <td style={tdV}><b>{formatDateIT(data)}</b></td>
          </tr>
          <tr>
            <td style={tdLab}>Sede impianto</td>
            <td style={tdV}>
              {val(cliente?.indirizzo)}
              <br />
              {val(cliente?.cap, "")} {val(cliente?.paese, "")}
            </td>
            <td style={tdLab}>Tecnico esecutore</td>
            <td style={tdV}>
              <b>{val(tecnicoNome)}</b>
              {tecnicoObj?.qualifica ? <><br />{tecnicoObj.qualifica}</> : null}
            </td>
          </tr>
          <tr>
            <td style={tdLab}>Referente cliente</td>
            <td style={tdV}>
              {val(cliente?.referente)}
              {cliente?.telefono ? <> — Tel. {cliente.telefono}</> : null}
            </td>
            <td style={tdLab}>Norma applicata</td>
            <td style={tdV}>{norma} — D.M. 1° Settembre 2021</td>
          </tr>
        </tbody>
      </table>

      {/* TABELLA TECNICA — header rosso scuro */}
      {tipoPres === "EST" ? (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 8.5, marginBottom: 8 }}>
          <thead>
            <tr style={{ background: ROSSO_S, color: "#fff" }}>
              <th style={th}>N°</th>
              <th style={th}>Posizione</th>
              <th style={th}>Agente</th>
              <th style={th}>Kg</th>
              <th style={th}>KgTot</th>
              <th style={th}>Costruttore</th>
              <th style={th}>Anno</th>
              <th style={th}>Matricola</th>
              <th style={th}>Tipo att.</th>
              <th style={th}>Manut.</th>
              <th style={th}>Pros. manm.</th>
              <th style={th}>Rev.</th>
              <th style={th}>Coll.</th>
              <th style={th}>Vita</th>
              <th style={th}>Esito</th>
              <th style={th}>Note</th>
            </tr>
          </thead>
          <tbody>
            {righe.map((r, idx) => {
              const ek = (r.esito || "nd").toLowerCase();
              const anno = annoOrEmpty(r.annoProduzione);
              const vita = calcVita(anno);
              const vitaScade = vita.mesiResidui !== null && vita.mesiResidui <= 12;
              return (
                <tr key={r.presidio.id}>
                  <td style={tdC}>{idx + 1}</td>
                  <td style={td}>{val(r.ubicazione)}</td>
                  <td style={td}>{val(r.agente)}</td>
                  <td style={tdC}>{val(r.pesoKg)}</td>
                  <td style={tdC}>{val(r.pesoTotaleKg)}</td>
                  <td style={td}>{val(r.costruttore)}</td>
                  <td style={tdC}>{val(r.annoProduzione)}</td>
                  <td style={tdC}>{val(r.matricola)}</td>
                  <td style={tdC}>att.{tipoOperazione}</td>
                  <td style={tdC}>{formatDateIT(data)}</td>
                  <td style={{ ...tdC, color: "#b91c1c", fontWeight: 700 }}>{formatDateIT(r.prossimaScadenza)}</td>
                  <td style={tdC}>{(r.revAnno && r.revAnno.trim()) || calcRev(anno)}</td>
                  <td style={tdC}>{(r.collAnno && r.collAnno.trim()) || calcColl(anno)}</td>
                  <td style={{ ...tdC, color: vitaScade ? "#b91c1c" : NERO_T, fontWeight: vitaScade ? 700 : 400 }}>
                    {(r.vitaAnno && r.vitaAnno.trim()) || vita.anno}
                    {!r.vitaAnno && vita.mesiResidui !== null && vita.mesiResidui <= 12 ? <> <span style={{ background: "#dc2626", color: "#fff", borderRadius: 3, padding: "0 4px", fontSize: 8 }}>{vita.mesiResidui}m</span></> : null}
                  </td>
                  <td style={{ ...tdC, fontWeight: 700, color: ESITO_COLOR[ek] || NERO_T }}>{ESITO_LABEL[ek] || ek.toUpperCase()}</td>
                  <td style={{ ...td, fontSize: 8 }}>{val(r.note, "")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        // Layout generico per REI / UES / IDR / NSP — colonne ridotte ma stesso stile
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 8.5, marginBottom: 8 }}>
          <thead>
            <tr style={{ background: ROSSO_S, color: "#fff" }}>
              <th style={th}>N°</th>
              <th style={th}>Codice</th>
              <th style={th}>Posizione</th>
              <th style={th}>Costruttore</th>
              <th style={th}>Anno</th>
              <th style={th}>Matricola</th>
              <th style={th}>Tipo att.</th>
              <th style={th}>Manut.</th>
              <th style={th}>Pros. manm.</th>
              <th style={th}>Esito</th>
              <th style={th}>Note</th>
            </tr>
          </thead>
          <tbody>
            {righe.map((r, idx) => {
              const ek = (r.esito || "nd").toLowerCase();
              return (
                <tr key={r.presidio.id}>
                  <td style={tdC}>{idx + 1}</td>
                  <td style={{ ...tdC, fontWeight: 700 }}>{val(r.presidio.codice)}</td>
                  <td style={td}>{val(r.ubicazione)}</td>
                  <td style={td}>{val(r.costruttore)}</td>
                  <td style={tdC}>{val(r.annoProduzione)}</td>
                  <td style={tdC}>{val(r.matricola)}</td>
                  <td style={tdC}>att.{tipoOperazione}</td>
                  <td style={tdC}>{formatDateIT(data)}</td>
                  <td style={{ ...tdC, color: "#b91c1c", fontWeight: 700 }}>{formatDateIT(r.prossimaScadenza)}</td>
                  <td style={{ ...tdC, fontWeight: 700, color: ESITO_COLOR[ek] || NERO_T }}>{ESITO_LABEL[ek] || ek.toUpperCase()}</td>
                  <td style={{ ...td, fontSize: 8 }}>{val(r.note, "")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* RIEPILOGO ORIZZONTALE 5 BOX */}
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 8 }}>
        <tbody>
          <tr>
            <td style={{ background: "#1A4F8A", color: "#fff", padding: "6px 10px", fontWeight: 700, fontSize: 11, textAlign: "left", border: "1px solid #fff", width: "30%" }}>
              Totale presidi verificati
            </td>
            <td style={{ background: "#1A4F8A", color: "#fff", padding: "6px 10px", fontWeight: 800, fontSize: 14, textAlign: "center", border: "1px solid #fff", width: "10%" }}>
              {righe.length}
            </td>
            <td style={{ background: "#22B14C", color: "#fff", padding: "6px 10px", fontWeight: 700, fontSize: 11, textAlign: "center", border: "1px solid #fff" }}>
              ✓ Conformi: <b>{conta.ok}</b>
            </td>
            <td style={{ background: "#B8860B", color: "#fff", padding: "6px 10px", fontWeight: 700, fontSize: 11, textAlign: "center", border: "1px solid #fff" }}>
              ⚠ Anomalie: <b>{conta.anom}</b>
            </td>
            <td style={{ background: "#C0392B", color: "#fff", padding: "6px 10px", fontWeight: 700, fontSize: 11, textAlign: "center", border: "1px solid #fff" }}>
              ✗ Non conf.: <b>{conta.nc}</b>
            </td>
            <td style={{ background: "#6b7280", color: "#fff", padding: "6px 10px", fontWeight: 700, fontSize: 11, textAlign: "center", border: "1px solid #fff" }}>
              ⊘ N.D. in loco: <b>{conta.nd}</b>
            </td>
          </tr>
        </tbody>
      </table>

      {/* NOTE GENERALI */}
      <div style={{ border: `1px solid #ccc`, background: "#fafafa", padding: "6px 10px", fontSize: 9.5, marginBottom: 8, minHeight: 28 }}>
        <b style={{ fontSize: 9 }}>Note generali</b>
        <div style={{ marginTop: 2 }}>{val(noteScheda, "—")}</div>
      </div>

      {/* NOTA BENE — rosso con sottosezioni in grassetto */}
      <div style={{ border: `1.5px solid #f5c6cb`, background: "#FDECEA", color: ROSSO_S, borderRadius: 4, padding: "8px 10px", fontSize: 9, marginBottom: 8, lineHeight: 1.45 }}>
        <div style={{ fontWeight: 800, color: ROSSO_S, marginBottom: 4, fontSize: 10 }}>
          ⚠ NOTA BENE — LIMITAZIONE DI RESPONSABILITÀ E ASSENZA REGISTRO
        </div>
        {/* Se l'utente ha personalizzato il testo, lo mostriamo come paragrafo unico
            invece dei blocchi predefiniti. */}
        {notaBene && notaBene !== VERBALE_DEFAULTS.notaBene ? (
          <div style={{ whiteSpace: "pre-line" }}>{notaBene}</div>
        ) : (
          NOTA_BENE_BLOCCHI.map(b => (
            <div key={b.tit} style={{ marginBottom: 3 }}>
              <b>{b.tit}:</b> {b.txt}
            </div>
          ))
        )}
      </div>

      {/* DICHIARAZIONE + FIRME (blocco unico, non spezzabile su due pagine) */}
      <div className="fg-firme-block" style={{ pageBreakInside: "avoid", breakInside: "avoid" }}>
      <div style={{ border: `1px solid #999`, background: "#fff", color: NERO_T, padding: "8px 10px", fontSize: 9.5, marginBottom: 12, lineHeight: 1.45, pageBreakInside: "avoid", breakInside: "avoid" }}>
        <span style={{ fontWeight: 800 }}>DICHIARAZIONE DI CONFORMITÀ (D.M. 1/9/2021):</span>{" "}
        {dichiarazione && dichiarazione !== VERBALE_DEFAULTS.dichiarazione
          ? dichiarazione
          : `Il sottoscritto ${val(tecnicoNome, "BRATTOLI GIUSEPPE")}, in qualità di Tecnico Manutentore Qualificato, dichiara che tutte le attrezzature sopra elencate sono state controllate a regola d'arte. I presidi con ESITO CONFORME risultano efficienti e pronti all'uso.`}
      </div>

      {/* FIRME */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 9.5, marginTop: 6, pageBreakInside: "avoid", breakInside: "avoid" }}>
        <tbody style={{ pageBreakInside: "avoid", breakInside: "avoid" }}>
          <tr style={{ pageBreakInside: "avoid", breakInside: "avoid" }}>
            <td style={{ width: "50%", verticalAlign: "top", padding: "8px 10px", border: "1px solid #999", background: GRIGIO_BG }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: NERO_T, marginBottom: 4, textAlign: "center" }}>
                Timbro e firma Tecnico manutentore abilitato
              </div>
              <div style={{ minHeight: 110, display: "flex", alignItems: "center", justifyContent: "center", background: "#fff" }}>
                {ditta?.timbroBase64
                  ? <img src={ditta.timbroBase64} alt="Timbro" style={{ maxWidth: 240, maxHeight: 110, objectFit: "contain" }} />
                  : <div style={{ height: 90, color: "#bbb", fontSize: 9 }}>(timbro)</div>}
              </div>
              <div style={{ borderTop: "1px solid #555", marginTop: 6, paddingTop: 4, textAlign: "center" }}>
                <div style={{ fontWeight: 600, fontSize: 9 }}>{val(ditta?.ragioneSociale, "3E di Brattoli Pasquale")}</div>
                <div style={{ fontWeight: 800, fontSize: 11, marginTop: 1 }}>{val(tecnicoNome)}</div>
                {tecnicoObj?.abilitazioneDm37 ? (
                  <div style={{ fontSize: 8, color: "#555" }}>Abil. D.M. 37/08: {tecnicoObj.abilitazioneDm37}</div>
                ) : null}
              </div>
            </td>
            <td style={{ width: "50%", verticalAlign: "top", padding: "8px 10px", border: "1px solid #999", background: GRIGIO_BG }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: NERO_T, marginBottom: 4, textAlign: "center" }}>
                Firma per ricevuta verbale — Responsabile cliente
              </div>
              <div style={{ minHeight: 110, display: "flex", alignItems: "center", justifyContent: "center", background: "#fff" }}>
                {firmaClienteBase64
                  ? <img src={firmaClienteBase64} alt="Firma cliente" style={{ maxWidth: 280, maxHeight: 110, objectFit: "contain" }} />
                  : <div style={{ color: "#bbb", fontSize: 9 }}>
                      {bozza ? "(la firma cliente verrà raccolta dopo il salvataggio)" : "(firma non acquisita)"}
                    </div>}
              </div>
              <div style={{ borderTop: "1px solid #555", marginTop: 6, paddingTop: 4, textAlign: "center" }}>
                <div style={{ fontWeight: 800, fontSize: 11 }}>{val(cliente?.ragioneSociale, "_____________________")}</div>
                <div style={{ fontWeight: 600, fontSize: 9, marginTop: 1 }}>{val(firmataDal || cliente?.referente, "")}</div>
                {firmaClienteData ? (
                  <div style={{ fontSize: 8, color: "#555", marginTop: 1 }}>
                    Firmata il {formatDateIT(firmaClienteData.slice(0, 10))}
                  </div>
                ) : null}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      </div>

      <div style={{ fontSize: 7.5, color: "#888", textAlign: "center", marginTop: 8 }}>
        Documento generato il {formatDateIT(new Date().toISOString().slice(0, 10))} — 3E Antincendio · {righe.length} interventi · {tipoNome}
      </div>
    </div>
  );
});

export default VerbaleScheda;

const th: React.CSSProperties = { border: "1px solid #fff", padding: "4px 4px", textAlign: "center", fontWeight: 700, fontSize: 8.5 };
const td: React.CSSProperties = { border: "1px solid #999", padding: "3px 4px", fontSize: 8.5, verticalAlign: "middle" };
const tdC: React.CSSProperties = { ...td, textAlign: "center" };
const tdLab: React.CSSProperties = { border: "1px solid #999", padding: "4px 8px", background: GRIGIO_BG, fontWeight: 700, fontSize: 9.5, width: "16%", verticalAlign: "top" };
const tdV: React.CSSProperties = { border: "1px solid #999", padding: "4px 8px", fontSize: 9.5, verticalAlign: "top", width: "34%" };

// Helpers riutilizzabili per export Word/PDF da qualsiasi ref del verbale.
export const VERBALE_DEFAULTS = {
  notaBene: NOTA_BENE_BLOCCHI.map(b => `${b.tit}: ${b.txt}`).join("\n\n"),
  dichiarazione:
    "Il sottoscritto, in qualità di Tecnico Manutentore Qualificato, dichiara che tutte le attrezzature " +
    "sopra elencate sono state controllate a regola d'arte. I presidi con ESITO CONFORME risultano " +
    "efficienti e pronti all'uso.",
};

// Escape HTML entità per evitare XSS quando interpoliamo stringhe controllate
// dall'utente (filename, clienteId, tipoPres) dentro <title> di un wrapper HTML.
// Il `verbaleHtml` proviene da .innerHTML di un nodo React-renderizzato, quindi è già
// escapato dal rendering React; non lo ri-escapiamo (rimarrebbe il markup distrutto).
function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeFilename(name: string): string {
  return String(name ?? "verbale")
    .replace(/[\\/:*?"<>|\r\n\t]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 200);
}

export function buildWordBlob(verbaleHtml: string, filename: string): { blob: Blob; filename: string } {
  const safeName = sanitizeFilename(filename);
  const wordHtml = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${escapeHtml(safeName)}</title>
<xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml>
<style>
  @page WordSection1 { size: 297mm 210mm; margin: 12mm 10mm 12mm 10mm; }
  div.WordSection1 { page: WordSection1; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 10pt; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #555; padding: 3px 4px; vertical-align: top; }
  html, body, *, *::before, *::after {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
</style></head>
<body><div class="WordSection1">${verbaleHtml}</div></body></html>`;
  return { blob: new Blob(["\ufeff", wordHtml], { type: "application/msword" }), filename: safeName };
}

export function downloadBlob(blob: Blob, filename: string) {
  const safeName = sanitizeFilename(filename);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = safeName;
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
}

export function printHtmlInNewWindow(verbaleHtml: string, title: string) {
  const w = window.open("", "_blank", "width=1200,height=800");
  if (!w) {
    alert("Il browser ha bloccato la finestra di stampa. Abilita i popup per questo sito.");
    return;
  }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm 10mm; }
  /* FONDAMENTALE: forza la stampa di colori di sfondo e bordi colorati anche
     quando l'utente NON spunta "Stampa sfondi" nel dialogo del browser.
     Senza queste regole il PDF risulta "spoglio" rispetto all'anteprima. */
  html, body, *, *::before, *::after {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
  body { font-family: Calibri, Arial, sans-serif; font-size: 10pt; margin: 0; padding: 0; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #555; padding: 3px 4px; vertical-align: top; }
  /* Forza i colori dei bordi/sfondo definiti inline a non essere rimossi */
  @media print {
    html, body, *, *::before, *::after {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
  }
  /* Il blocco DICHIARAZIONE + FIRME deve restare unito su una sola pagina */
  .fg-firme-block, .fg-firme-block * { page-break-inside: avoid !important; break-inside: avoid !important; }
  .fg-firme-block tr, .fg-firme-block td { page-break-inside: avoid !important; break-inside: avoid !important; }
</style></head><body>${verbaleHtml}</body></html>`);
  w.document.close();
  setTimeout(() => { w.focus(); w.print(); }, 350);
}
