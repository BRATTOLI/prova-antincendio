import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { BookOpen, ChevronRight, FileText, ShieldCheck, ListChecks, Printer, Calendar, QrCode, Database, Camera, Wrench, Receipt, Users, BarChart3, Settings as SettingsIcon, FileSpreadsheet, ScanLine, Package, ClipboardList, Route as RouteIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { api, type Ditta, type Tecnico } from "@/lib/api";
import {
  TIPI_PRESIDIO_LIST,
  OPERAZIONI_EST,
  calcolaProssimaScadenza,
} from "@/lib/normativa";

interface ModuloDoc {
  href: string;
  titolo: string;
  icona: React.ComponentType<{ className?: string }>;
  cosa: string;
  comeUsare: string[];
  collegamentiNorma?: string[];
}

const MODULI: ModuloDoc[] = [
  {
    href: "/dashboard",
    titolo: "Dashboard",
    icona: BarChart3,
    cosa: "Colpo d'occhio generale: KPI clienti/presidi, scaduti, in scadenza, ultime schede, alert estintori fuori vita.",
    comeUsare: [
      "Apri la home: vedi 5 riquadri KPI in alto e gli alert rossi/arancio sotto.",
      "Clicca su un riquadro per filtrare presidi/clienti corrispondenti.",
      "L'alert ‘Estintori fuori vita’ elenca i presidi EST che hanno raggiunto 18 anni dall'anno di produzione (UNI 9994-1:2024).",
    ],
    collegamentiNorma: ["D.M. 1° settembre 2021", "UNI 9994-1:2024"],
  },
  {
    href: "/clienti",
    titolo: "Clienti",
    icona: Users,
    cosa: "Anagrafica completa committenti con CPI, referente, contatti, scadenza CPI e contatore presidi.",
    comeUsare: [
      "‘+ Nuovo cliente’ apre il modulo anagrafica.",
      "Click sul numero presidi → vai alla scheda cliente con elenco presidi e schede.",
      "Lo stato si aggiorna automaticamente: Attivo / CPI in scadenza (≤ 90 gg) / Urgente (scaduto).",
    ],
  },
  {
    href: "/presidi",
    titolo: "Presidi",
    icona: ShieldCheck,
    cosa: "Archivio completo presidi antincendio con filtri per tipo, ricerca per codice/matricola/cliente, campanella scadenza colorata.",
    comeUsare: [
      "Filtri colorati per tipo in alto (estintori, idranti, REI, UES, ecc.).",
      "‘+ Nuovo presidio’ inserimento manuale; campi: codice, tipo, ubicazione, matricola, anno produzione, agente, costruttore, revisione, collaudo, fine vita.",
      "Apri un presidio per vedere il QR pubblico, lo storico interventi e generare la targhetta Dymo.",
    ],
    collegamentiNorma: ["D.M. 1° settembre 2021"],
  },
  {
    href: "/schede",
    titolo: "Schede di manutenzione",
    icona: ClipboardList,
    cosa: "Registro semestrale conforme al D.M. 01/09/2021. Ogni scheda raccoglie più interventi su presidi del cliente con esito, note, prossima scadenza.",
    comeUsare: [
      "‘+ Nuova scheda’ → seleziona cliente, data, tecnico, tipo operazione.",
      "‘Aggiungi tutti i presidi del cliente’ popola la tabella in un click.",
      "Per ogni riga: scegli esito (Conforme/Anomalia/N.C./N.V.) e nota. La prossima scadenza viene proposta dal sistema in base alla norma.",
      "Salva → la scheda è disponibile per stampa, firma cliente touch e generazione preventivo da anomalie.",
    ],
    collegamentiNorma: ["D.M. 1° settembre 2021 art. 5"],
  },
  {
    href: "/scadenzario",
    titolo: "Scadenzario",
    icona: Calendar,
    cosa: "Tutti i presidi ordinati per urgenza con codice colore: rosso scaduti, arancio 30 gg, giallo 90 gg, verde 365 gg.",
    comeUsare: [
      "Vista mensile e lista; filtra per cliente, tipo, esito.",
      "Esportabile per pianificare il giro tecnico del mese.",
    ],
  },
  {
    href: "/giro-tecnico",
    titolo: "Giro tecnico",
    icona: RouteIcon,
    cosa: "Pianificatore mensile per zona: clienti con presidi in scadenza nel mese selezionato, raggruppati geograficamente.",
    comeUsare: [
      "Seleziona il mese in alto; il sistema raggruppa per zona/CAP.",
      "Per ogni cliente vedi il numero di presidi da verificare e l'indirizzo.",
    ],
  },
  {
    href: "/qrcode",
    titolo: "QR Code",
    icona: QrCode,
    cosa: "Generatore QR per registro cliente o singolo presidio. Il QR contiene l'URL pubblico navigabile.",
    comeUsare: [
      "Seleziona cliente per generare il QR del registro completo.",
      "Oppure inserisci codice presidio per il QR del singolo presidio.",
      "Scarica il PNG ad alta risoluzione, pronto per la stampa o per la targhetta Dymo.",
    ],
  },
  {
    href: "/scanner",
    titolo: "Scanner QR",
    icona: ScanLine,
    cosa: "Scansiona un QR FireGuard dalla fotocamera del dispositivo per aprire direttamente la scheda del presidio.",
    comeUsare: [
      "Inquadra il QR — l'app naviga automaticamente al presidio.",
      "Funziona anche con la fotocamera nativa del telefono cliente/VV.F.",
    ],
  },
  {
    href: "/preventivi",
    titolo: "Preventivi",
    icona: Receipt,
    cosa: "Genera preventivi automaticamente dalle anomalie rilevate in una scheda; importa/esporta in PDF.",
    comeUsare: [
      "Da una scheda con anomalie: ‘Genera preventivo’ — voci precompilate, prezzi dal listino ricambi.",
      "Modifica righe, aggiungi note, esporta PDF da consegnare al cliente.",
    ],
  },
  {
    href: "/ricambi",
    titolo: "Listino ricambi",
    icona: Package,
    cosa: "Tariffario interno per la generazione automatica dei preventivi.",
    comeUsare: [
      "Aggiungi/modifica voci ricambi con codice, descrizione, prezzo.",
      "Le voci sono usate dai preventivi quando si associa un'anomalia a un ricambio.",
    ],
  },
  {
    href: "/schede-bianche",
    titolo: "Schede bianche",
    icona: FileText,
    cosa: "Modelli stampabili per il sopralluogo: porta in cantiere, compila a mano, poi inserisci a sistema.",
    comeUsare: [
      "Seleziona il tipo di presidio, scarica/stampa, compila a mano sul posto.",
      "Rientrato in ufficio, inserisci i dati o usa Import Excel.",
    ],
  },
  {
    href: "/import-excel",
    titolo: "Import Excel",
    icona: FileSpreadsheet,
    cosa: "Import massivo di clienti e presidi da file Excel con riconoscimento automatico colonne.",
    comeUsare: [
      "Trascina il file nella zona dedicata.",
      "Verifica la mappatura colonne (matricola, ubicazione, tipo, anno...) e conferma.",
    ],
  },
  {
    href: "/bi",
    titolo: "Business Intelligence",
    icona: BarChart3,
    cosa: "Grafici e statistiche di portafoglio: presidi per tipo, fatturato per cliente, distribuzione esiti, scadenze.",
    comeUsare: [
      "Apri la pagina per vedere i grafici aggregati.",
      "Usa i filtri per anno/cliente/tipo presidio.",
    ],
  },
  {
    href: "/impostazioni",
    titolo: "Impostazioni",
    icona: SettingsIcon,
    cosa: "Dati ditta, tecnici, timbro/firma, colori, parametri stampa.",
    comeUsare: [
      "‘Dati ditta’: carica timbro PNG (apparirà sulle schede stampate).",
      "‘Tecnici’: aggiungi tecnici abilitati con qualifica e D.M. 37/08.",
    ],
  },
];

const FUNZIONI_TRASVERSALI = [
  { titolo: "Stampa scheda manutenzione (PDF/Stampante)", icona: Printer, cosa: "Da ogni scheda: tasto ‘Stampa’ apre il dialogo nativo del browser con anteprima A4 conforme. Include intestazione ditta, dati cliente, tabella interventi, NOTA BENE, dichiarazione di conformità D.M. 01/09/2021, firme/timbro.", dove: "/schede/:id" },
  { titolo: "Targhetta Dymo (Point and Print)", icona: QrCode, cosa: "Stampa etichetta adesiva 89×36 / 54×25 / 104×159 mm con QR dinamico navigabile.", dove: "Pagina presidio + tabella presidi cliente" },
  { titolo: "Firma cliente touch", icona: FileText, cosa: "Cattura firma su touchscreen/mouse, salvata in base64 sulla scheda; apparirà nel riquadro firma del PDF.", dove: "/schede/:id → ‘Firma cliente’" },
  { titolo: "Foto anomalie", icona: Camera, cosa: "Allega foto a un intervento con anomalia; appare in fondo alla scheda stampata, raggruppata per intervento.", dove: "/schede/:id → ‘Foto anomalie’" },
  { titolo: "Dymo + QR pubblico", icona: QrCode, cosa: "Il QR rimanda all'URL pubblico del presidio, accessibile a VV.F. e organi di controllo per consultare lo storico.", dove: "Tabella presidi + scheda presidio" },
];

const ESITI_INFO = [
  { codice: "ok",   label: "CONFORME",     colore: "#1a7a3c", desc: "Presidio in regola, nessuna azione richiesta." },
  { codice: "anom", label: "ANOMALIA",     colore: "#856404", desc: "Difetto risolvibile durante l'intervento o programmabile." },
  { codice: "nc",   label: "NON CONFORME", colore: "#9b1c1c", desc: "Richiede sostituzione/intervento risolutivo prima della prossima scadenza." },
  { codice: "nd",   label: "N.V.",          colore: "#856404", desc: "Non verificato (presidio non disponibile in loco al momento del controllo)." },
];

export default function ManualePage() {
  const [ditta, setDitta] = useState<Ditta | null>(null);
  const [tecnici, setTecnici] = useState<Tecnico[]>([]);
  const [stats, setStats] = useState<{ presidi: number; clienti: number; schede: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.ditta.get().catch(() => null),
      api.tecnici.list().catch(() => [] as Tecnico[]),
      api.dashboard.stats().catch(() => null),
    ]).then(([d, t, s]) => {
      if (cancelled) return;
      setDitta(d);
      setTecnici(t);
      if (s) setStats({ presidi: s.totalePresidi, clienti: s.totaleClienti, schede: s.totaleSchede });
    });
    return () => { cancelled = true; };
  }, []);

  const oggi = useMemo(() => {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }, []);

  // Esempio dinamico calcolo scadenza (oggi + semestrale per estintori)
  const esempioScadenzaEst = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return {
      controllo: calcolaProssimaScadenza(today, "EST", "4.5"),
      revisione: calcolaProssimaScadenza(today, "EST", "4.6"),
      collaudo:  calcolaProssimaScadenza(today, "EST", "4.7"),
    };
  }, []);

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6" data-testid="page-manuale">
      {/* HEADER */}
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
          <BookOpen className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold leading-tight">Manuale d'uso 3E Antincendio</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Documentazione operativa — autoaggiornata al {oggi}
            {ditta?.ragioneSociale ? <> · per <b>{ditta.ragioneSociale}</b></> : null}
            {stats ? <> · {stats.clienti} clienti · {stats.presidi} presidi · {stats.schede} schede</> : null}
          </p>
        </div>
      </div>

      {/* INTRODUZIONE */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="w-4 h-4 text-primary" />
            Cos'è 3E Antincendio
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm space-y-2 leading-relaxed">
          <p>
            <b>3E Antincendio</b> è il gestionale antincendio della ditta <b>{ditta?.ragioneSociale ?? "3E di Brattoli Pasquale"}</b>.
            Gestisce clienti, presidi, manutenzioni semestrali, storico interventi, QR Code, scadenze, preventivi
            e documenti di consegna conformi al <b>D.M. 1° settembre 2021</b> e alle norme UNI di settore.
          </p>
          <p className="text-xs text-muted-foreground">
            Login: <code>admin@fireguard.it</code> · Stack: PostgreSQL + Express + React. Tutti i dati
            sono salvati su database centralizzato con sessione cifrata.
          </p>
        </CardContent>
      </Card>

      {/* TIPI PRESIDIO + NORMATIVA — AUTOGENERATO */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ListChecks className="w-4 h-4 text-primary" />
            Tipi di presidio gestiti — periodicità e norma
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted">
                <tr>
                  <th className="text-left p-2">Cod.</th>
                  <th className="text-left p-2">Tipo</th>
                  <th className="text-left p-2">Norma</th>
                  <th className="text-left p-2">Controllo</th>
                  <th className="text-left p-2">Revisione</th>
                  <th className="text-left p-2">Collaudo</th>
                  <th className="text-left p-2">Fine vita</th>
                </tr>
              </thead>
              <tbody>
                {TIPI_PRESIDIO_LIST.map(t => (
                  <tr key={t.codice} className="border-t">
                    <td className="p-2 font-mono font-semibold">{t.codice}</td>
                    <td className="p-2">{t.nome}</td>
                    <td className="p-2 text-muted-foreground">{t.norma}</td>
                    <td className="p-2">{t.controlloPeriodicoMesi} mesi</td>
                    <td className="p-2">{t.revisioneAnni ? `${t.revisioneAnni} anni` : "—"}</td>
                    <td className="p-2">{t.collaudoAnni ? `${t.collaudoAnni} anni` : "—"}</td>
                    <td className="p-2">{t.fineVitaAnni ? `${t.fineVitaAnni} anni` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">
            Fonte: <b>D.M. 1° settembre 2021</b> e norme UNI specifiche per ogni famiglia. Il calcolo della prossima
            scadenza è automatico ed è basato su questa tabella.
          </p>
        </CardContent>
      </Card>

      {/* OPERAZIONI ESTINTORI */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wrench className="w-4 h-4 text-primary" />
            Operazioni di manutenzione estintori (UNI 9994-1:2024)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted">
                <tr>
                  <th className="text-left p-2">Att.</th>
                  <th className="text-left p-2">Operazione</th>
                  <th className="text-left p-2">Periodicità</th>
                  <th className="text-left p-2">Esecutore</th>
                </tr>
              </thead>
              <tbody>
                {OPERAZIONI_EST.map(o => (
                  <tr key={o.codice} className="border-t">
                    <td className="p-2 font-mono">att.{o.codice}</td>
                    <td className="p-2">{o.label}</td>
                    <td className="p-2">{o.periodicitaMesi >= 12 ? `${o.periodicitaMesi / 12} ann${o.periodicitaMesi === 12 ? "o" : "i"}` : `${o.periodicitaMesi} mes${o.periodicitaMesi === 1 ? "e" : "i"}`}</td>
                    <td className="p-2 text-muted-foreground">{o.esecutore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 p-3 rounded-md bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 text-xs">
            <b>Esempio calcolo scadenza con data odierna:</b>
            <ul className="mt-1 ml-4 list-disc space-y-0.5">
              <li>Controllo periodico (att. 4.5) → prossima scadenza <b>{esempioScadenzaEst.controllo}</b></li>
              <li>Revisione programmata (att. 4.6) → <b>{esempioScadenzaEst.revisione}</b></li>
              <li>Collaudo bombola (att. 4.7) → <b>{esempioScadenzaEst.collaudo}</b></li>
            </ul>
            <p className="mt-1.5 text-muted-foreground">Le date sono sempre fissate all'ultimo giorno del mese per flessibilità di pianificazione.</p>
          </div>
        </CardContent>
      </Card>

      {/* MODULI APP — AUTOGENERATI DAI ROUTE */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="w-4 h-4 text-primary" />
            I moduli dell'app — pagina per pagina
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {MODULI.map(m => {
            const Icon = m.icona;
            return (
              <div key={m.href} className="border rounded-md p-3 hover-elevate" data-testid={`manuale-modulo-${m.href.replace("/", "")}`}>
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-md bg-primary/10 text-primary shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-sm">{m.titolo}</h3>
                      <Link href={m.href}>
                        <span className="text-xs text-primary hover:underline cursor-pointer flex items-center gap-0.5">
                          {m.href} <ChevronRight className="w-3 h-3" />
                        </span>
                      </Link>
                      {m.collegamentiNorma?.map(n => (
                        <Badge key={n} variant="secondary" className="text-[10px] px-1.5 py-0">{n}</Badge>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{m.cosa}</p>
                    <ul className="text-xs mt-2 space-y-0.5 list-disc ml-4">
                      {m.comeUsare.map((step, i) => <li key={i}>{step}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* FUNZIONI TRASVERSALI */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Printer className="w-4 h-4 text-primary" />
            Funzioni trasversali (stampa, firma, foto, QR)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {FUNZIONI_TRASVERSALI.map(f => {
            const Icon = f.icona;
            return (
              <div key={f.titolo} className="flex items-start gap-3 p-2.5 border rounded-md">
                <div className="p-1.5 rounded-md bg-muted shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 text-xs">
                  <div className="font-semibold">{f.titolo}</div>
                  <div className="text-muted-foreground mt-0.5">{f.cosa}</div>
                  <div className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground/70">Dove: {f.dove}</div>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* ESITI */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Codici esito intervento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {ESITI_INFO.map(e => (
            <div key={e.codice} className="flex items-start gap-3 text-xs">
              <span className="px-2 py-0.5 rounded font-bold text-white text-[10px] shrink-0" style={{ background: e.colore }}>
                {e.label}
              </span>
              <span className="text-muted-foreground">{e.desc}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* TECNICI ATTIVI — DINAMICO */}
      {tecnici.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Tecnici abilitati ({tecnici.filter(t => t.attivo).length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-xs space-y-1">
              {tecnici.filter(t => t.attivo).map(t => (
                <li key={t.id} className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">{t.qualifica || "Tecnico"}</Badge>
                  <span className="font-medium">{t.nome}</span>
                  {t.abilitazioneDm37 && <span className="text-muted-foreground">— D.M. 37/08: {t.abilitazioneDm37}</span>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* FOOTER */}
      <div className="text-[11px] text-muted-foreground text-center pt-2 pb-6">
        Manuale generato dinamicamente dal codice e dai dati della ditta — nessuna pagina statica da aggiornare a mano.
        <br />Versione del documento: {oggi}.
      </div>
    </div>
  );
}
