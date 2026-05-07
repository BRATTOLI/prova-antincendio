# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Applications

### FireGuard Manager V2 (`artifacts/fireguard-v2`)
Professional fire safety management app for Italian technicians. React + Vite frontend.
- Preview path: `/fireguard-v2`
- **Test login**: `admin@fireguard.it` / `fireguard2024`
- `src/lib/normativa.ts` — single source of truth for D.M. 01/09/2021 + UNI 9994-1:2024 expiry rules (16 presidio types + 6 EST operations). Used by `pages/scheda-nuova.tsx` (auto-fill prossima scadenza) and `pages/manuale.tsx` (auto-generated user manual).
- `pages/manuale.tsx` (route `/manuale`, sidebar entry "Manuale d'uso") — fully dynamic manual: pulls company/technicians/stats from API and re-renders the rules tables from `lib/normativa.ts` so docs never drift from code.

### API Server (`artifacts/api-server`)
Express 5 REST API backend with PostgreSQL session auth.
- Preview path: `/api`
- Session-based auth via `express-session` + `connect-pg-simple`
- Password hashing via Node.js built-in `crypto.scrypt`

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (ESM bundle)
- **Auth**: express-session + connect-pg-simple (session table created manually)

## DB Schema (lib/db/src/schema/) — Professional V2
- `utenti` — app users (admin/tecnico)
- `ditta` — singleton row with company profile (ragioneSociale, indirizzo, citta, telefono, cellulare, email, web, piva, cciaa, dm37, certificazioni, logoUrl)
- `tecnici` — technicians (separate table; no longer an array on `ditta`)
- `clienti` — fire safety clients with **TEXT id** like `CLI-001` (not numeric). Address split into `indirizzo` + `cap` + `comune` + `paese` (country/province).
- `presidi` — fire safety equipment (16 types: EST, REI, UES, IDR, NSP, MAN, GDP, SPK, EM, PUL, RIV, RCA, CEN, EFC, SEG, LIB)
- `presidi_rei_dettagli` — REI door details (19 columns: tipoRei, ante, marcaCe, dinamometro…)
- `presidi_ues_dettagli` — UES exit details (15 columns)
- `schede_manutenzione` — **grouping entity** for maintenance work (data, tecnico, tipoScheda, operazione, norma, dichiarazione, firmataDal)
- `interventi` — single intervention rows linked to a scheda, with **snapshot fields** of the presidio at the time of the intervention (codice/tipo/ubicazione/matricola/peso/agente/anni…)
- `interventi_foto` — photo attachments per intervention (base64 JPEG, descrizione), CASCADE on intervention delete
- `ricambi` — price-list catalog (codice, descrizione, unita, **categoria** = tipo presidio o `GEN`, prezzoUnitario, attivo)
- `preventivi` — quotes (numero `PREV-YYYY-NNN`, clienteId, schedaId opt., data, stato `bozza|inviato|accettato|rifiutato`, oggetto, note, iva, totali). Numerazione protetta da `pg_advisory_xact_lock(7411003)`.
- `preventivi_voci` — quote line items (preventivoId CASCADE, ricambioId opt., presidioId opt., codice/descrizione/unita/quantita/prezzoUnitario/totale/motivo)
- `session` — express-session storage (plain SQL, not in Drizzle schema)
- `schede_manutenzione.firmaClienteBase64` + `firmaClienteData` — touchpad-captured client signature (PNG base64) and timestamp

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/scripts run import` — import legacy data (17 clienti, 284 presidi, 31 schede, 305 interventi)

## Notes
- `artifacts/fireguard-v2/src/lib/firebase.ts` and `firestore.ts` are legacy files excluded from TS compilation
- Frontend uses simple fetch-based `src/lib/api.ts` — NOT the generated React Query hooks
- `lib/api.ts` auto-normalizes empty-string date fields (`""` → `null`) before submit
- Esiti are normalized lowercase (`ok`/`nc`/`nd`/`anom`/`exp`); UI helpers `esitoLabel` and `esitoColorClass` exported from `lib/api.ts`
- `POST /api/schede` is wrapped in a single DB transaction (atomic scheda + interventi + presidi updates)
- `SESSION_SECRET` env var is required in production; dev fallback logs a warning

## FireGuard V2 — Brand & UI
- **Brand colors** (3E Antincendio): primary blue `#1A4F8A` (HSL `213 68% 32%`), destructive red `#C0392B` (HSL `6 64% 46%`). Sidebar = dark navy `213 47% 17%` with red active state.
- **Print sheets** (`SchedaPrint.tsx`): A4 landscape, header colored per type (`meta.colore` from TIPI_META), `colsForType()` returns the column subset for each presidio family (EST has agente+rev+coll, IDR/NSP/MAN/GDP/SPK have rev+coll, REI has fineVita = annoProd+18, UES is minimal, others standard). Auto-attached `ditta.timbroBase64` in tecnico signature box.
- **Pages**:
  - `/qrcode` — generates QR codes (using `qrcode` lib client-side) for clienti and presidi pointing to `${origin}/clienti/{id}` and `/presidi/{id}`. Last 8 interventi shown alongside.
  - `/schede-bianche` — printable empty forms for the 16 presidio types, opens in new window with A4-portrait layout, type-specific extra fields.
  - `/scadenzario` — KPI cards + 12-month calendar grid (filterable) + ordered list.
- **Firma cliente touchpad + Foto anomalie** (Modulo 1):
  - `FirmaClienteDialog` (uses `react-signature-canvas`) → PATCH `/api/schede/:id/firma` body `{ firmaClienteBase64, firmataDal }`. Body limit 10mb, signature capped at 2mb.
  - `FotoAnomalie` per intervento — input `accept="image/*" capture="environment"`, compressed via `lib/imageCompress.ts` (1280px max side, JPEG q0.7, ~150-400KB) → POST `/api/interventi/:id/foto`. Photos lazy-loaded, cascade-deleted with the intervention.
  - `SchedaPrint` shows the cliente signature in the firme section + a "DOCUMENTAZIONE FOTOGRAFICA ANOMALIE" page (page-break-before) with photos grouped per intervention.
- **Import Excel** (`/import-excel`, libreria `xlsx@0.18.5`):
  - Pagina `pages/import-excel.tsx` con Step1 (16 cards tipo presidio) + Step2 (drop zone .xlsx/.xls/.csv) + Preview (mapping fuzzy colonne `colVal/colValKg/colValKgTot` + tabella prime 10 righe + selettore cliente sempre visibile).
  - `buildPresidio` ricalca il monolite originale: modalità default per EST e tipi standard, REI con colonne fisse 0–22, UES con colonne fisse 0–23.
  - Endpoint `POST /api/import/bulk` (`routes/import.ts`) — transazione drizzle: risolve cliente (`clienteId` esistente o `nuovoCliente` con id `CLI-NNN` autogenerato), genera codici `IMP-NNN` per-cliente, dedup per matricola scoped per tipo presidio (skip per IDR/NSP), inserisce presidi + dettagli REI/UES atomicamente.
  - **Race-safe**: `pg_advisory_xact_lock` su namespace globale per `CLI-NNN` e per-cliente per `IMP-NNN`. Status code corretti: 400 (body invalido), 404 (cliente non trovato), 201 (ok).

## FireGuard V2 — Modulo 2: Operatività sul campo
- **Giro tecnico** (`/giro-tecnico`, `routes/giro-tecnico.ts`):
  - GET `?mese=YYYY-MM` — query unica con join clienti/presidi, filtra per scadenze nel mese; raggruppa in JS per `comune+cap` (zone), poi per cliente; calcola `stimaMinuti` (15min cliente + 5min presidio).
  - UI: date picker mese, cards riassuntive (zone/clienti/presidi), liste espandibili per zona con dettaglio presidi e link diretto a `/clienti/:id` e `/presidi/:id`.
- **Listino ricambi** (`/ricambi`, `routes/ricambi.ts`):
  - CRUD completo con inline-edit nella tabella, filtro categoria + ricerca.
  - `categoria` corrisponde al tipo presidio (es. `EST`, `REI`) o `GEN` per voci generiche; `attivo='1'/'0'` per disattivare senza cancellare.
- **Preventivi** (`/preventivi`, `/preventivi/:id`, `routes/preventivi.ts`):
  - Lista + dialog "Nuovo preventivo" + dettaglio con editor voci, totali calcolati lato server (`ricalcolaTotali`).
  - Numerazione `PREV-YYYY-NNN` con **`pg_advisory_xact_lock(LOCK_PREVENTIVI=7411003)`** in transazione (anti-collisione).
  - **Row-lock `SELECT ... FOR UPDATE`** sul preventivo durante PATCH per impedire ricalcolo totali concorrente.
  - **POST `/preventivi/da-scheda/:id`**: bottone "Genera preventivo" nella scheda-detail (visibile solo se ci sono anomalie). Per ogni intervento con `esito !== 'ok'`, cerca tutti i ricambi attivi con `categoria === presidio.tipo` e li inserisce come voci pre-compilate. Errore 400 con messaggio se listino vuoto.
  - **PDF preventivo** (`jsPDF` lato client): header ditta + box cliente + tabella voci paginata (rowH dinamico per descrizione+motivo) + totali (imp/IVA/finale) + footer paginazione. Caratteri italiani via WinAnsiEncoding default.
  - Tasto **Email** apre `mailto:` con corpo precompilato all'indirizzo cliente.
- **Scanner QR** (`/scanner`, libreria `html5-qrcode`):
  - Camera environment, parsa URL `.../presidi/{id}` o ID puro, fallback inserimento manuale.
  - Cleanup `stop()+clear()` in `useEffect` return; gestione esplicita errori permission/no-camera.

## FireGuard V2 — Modulo 3: BI, Backup, Tablet & Dark Mode
- **Backup dati** (`routes/backup.ts`):
  - `GET /api/backup` → JSON dump completo di tutte le tabelle (`Promise.all`); esclude `interventi_foto` (foto base64 esplodono il file) e `utenti.passwordHash`.
  - **Protetto da `requireAdmin`** (in `lib/middleware.ts`): solo utenti con `ruolo === 'admin'` possono scaricare il dump. I tecnici ricevono `403`. Il middleware fa una singola query per leggere il ruolo dalla sessione attiva.
  - UI in **Impostazioni**: due bottoni "Esporta Excel (.xlsx)" e "Esporta JSON". Il JSON è un download diretto (cookie session same-origin); l'Excel scarica il JSON poi costruisce un workbook multi-sheet client-side con `xlsx@0.18.5` (1 sheet per tabella, 31 char limit nei nomi).
  - **Limite scala**: l'endpoint costruisce l'intero payload in memoria + `JSON.stringify`. Per il caso d'uso di Pasquale Brattoli (singolo studio, ordini di centinaia di clienti/presidi) è ampiamente sotto i limiti del Node heap. Se in futuro il dataset cresce di un ordine di grandezza, considerare lo streaming con `JSONStream` o uno script CLI separato.
  - **Restore** `POST /api/restore` (admin only): accetta lo stesso JSON, validazione struttura minimale (almeno una chiave nota), transazione atomica `db.transaction` che fa DELETE in ordine inverso FK + INSERT con helper `fixTs` (converte stringhe ISO → `Date` per colonne timestamp) + reset sequenze via `setval(pg_get_serial_sequence(...), MAX(id))`. Mantiene `utenti` esistenti per non perdere il login admin in produzione (sostituisce solo se `includeUsers=true` nel payload). UI in Impostazioni: bottone "Carica e ripristina backup JSON" con doppia conferma via `confirmDelete()`. `express.json` limit alzato a 100mb per backup grandi. Usato per migrare i dati dev→prod (Replit gestisce solo lo schema in publish, non i dati).
- **Business Intelligence** (`/bi`, `routes/bi.ts`):
  - Endpoint singolo `GET /api/bi/stats` che lancia 6 query in parallelo: KPI totali (clienti/presidi/schede/interventi/preventivi), interventi/mese (ultimi 12 mesi via join `schede_manutenzione.data`), presidi per tipo, distribuzione esiti, materiali consumati top-20 da preventivi inviati/accettati, preventivi per stato anno corrente.
  - I mesi mancanti vengono riempiti con count=0 lato server per grafico continuo.
  - Frontend `pages/bi.tsx` con `recharts`: 5 KPI cards, BarChart interventi/mese, BarChart orizzontale presidi/tipo, PieChart esiti, lista preventivi/stato con totali in EUR, tabella materiali consumati.
  - I colori degli assi/griglia/tooltip si adattano al tema (`useTheme()` da `next-themes`).
- **Dark Mode** (`next-themes` + Tailwind v4 `@custom-variant dark`):
  - `<ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="fireguard-theme">` montato in `main.tsx`.
  - Variabili CSS già definite in `index.css` per `:root` (light) e `.dark` (incluso `--sidebar`, `--chart-*`).
  - Componente `components/ThemeToggle.tsx` (variant sidebar/inline) usato sia nel footer della sidebar che nella card "Aspetto" di Impostazioni (3 opzioni: chiara/scura/sistema).
- **Ottimizzazione tablet** (`AppLayout.tsx`):
  - Sidebar visibile da `md:` (768px) invece di `lg:` (1024px) per renderla persistente già su iPad.
  - Touch target più ampi su mobile/tablet: voci nav `py-3` (compresse a `py-2.5` da `md:`), bottoni icona con `p-2` per area di tap ≥40px.

## FireGuard V2 — Modulo 4: Point and Print Targhette Dymo
- **Helper QR centralizzato** (`lib/qrUtils.ts`):
  - `getPresidioPublicUrl(id)` / `getClientePublicUrl(id)` → URL completo `${origin}${BASE_URL}presidi/${id}` (BASE_URL Vite include il prefisso artifact, es. `/fireguard-v2/`). Scansionando il QR da qualsiasi app fotocamera del telefono si arriva esattamente alla pagina del presidio nel gestionale.
  - `generateQrDataUrl(text, opts)` con error correction level **H** di default (resiste fino al 30% di danni: graffi, sporco, sbiadimento — fondamentale per un'etichetta fisica esposta).
- **Dialog "Point and Print"** (`components/dymo/DymoLabelDialog.tsx`):
  - 3 formati Dymo selezionabili: **89×36mm** (99012, standard), **54×25mm** (11352, compatta), **104×159mm** (4XL, formato grande).
  - Anteprima 1:1 a video (con scala visibile maggiorata) che riproduce esattamente il layout di stampa: QR + intestazione ditta + tipo presidio + codice monospace + ubicazione + scadenza.
  - Stampa via **iframe nascosto** con `@page { size: WxH; margin: 0 }` per imporre al browser le dimensioni fisiche esatte; il documento iframe contiene uno `<script>` che chiama `window.print()` su `load`. Cleanup automatico del nodo iframe dopo 30s.
  - Tutti i valori utente passano attraverso `escapeHtml()` prima di essere iniettati nell'HTML dell'iframe (XSS safe).
  - Risoluzione QR scalata sul formato (`def.qrMm * 10` px) per garantire stampa nitida senza scalettature.
- **Punti di accesso (Point and Print)**:
  - **Tabella presidi nel `cliente-detail`**: icona `Printer` (h-9 w-9 ghost) in coda a ogni riga; click apre il dialog per quel presidio. Lo `Link` di navigazione è ora limitato all'area informativa (split del riquadro) così il tap sulla stampante non porta alla pagina del presidio.
  - **Pagina `presidio-detail`**: bottone primario "Stampa Targhetta Dymo" sotto il QR + bottone secondario "Scarica QR (PNG)". Il QR mostrato in pagina ora usa l'URL pubblico (era `FIREGUARD:PRESIDIO:{id}`, non navigabile).

## Registro Antincendio (pagina `/registro`) — MODULO OPERATIVO PRIMARIO

Riproduce fedelmente la sezione "Registro interventi" del file HTML originale (`id="registro"` + `renderSchedaEST/REI/UES/IDR` in `attached_assets/FireGuard_3E_2026-05-02(1)_1777731700137.html`) — è la pagina dove il tecnico chiude le manutenzioni semestrali in massa per cliente, una griglia editabile con checklist tecnica per tipologia.

- **Header form** (sticky): Cliente · Data intervento · Tipo operazione UNI 9994-1 (att. 4.4-4.9) · Tecnico · Note generali.
- **Tab tipi presidio**: pillole colorate (🧯 EST, 🚪 REI, 🚨 UES, 🚿 IDR, 🌀 NSP...) generate dinamicamente solo per i tipi presenti dal cliente, con counter.
- **Bulk actions**: "✅ Tutti CONFORMI" (imposta esito=ok + tutti i P./N./N.E. a `P.` per REI/UES) · "⚠️ Tutti ANOMALIA" · "Kg/KgTot Applica a tutti" (solo EST) · "Ricalcola scadenze".
- **Griglia editabile per tipo** (mirror dell'HTML originale):
  - **EST** (~10 col): ubicazione · agente · kg · kgtot · costruttore · anno · matricola · prox.scad. · esito · note.
  - **REI** (~20 col): tipo REI · ante · costr · anno · matricola + checklist tecnica `P./N./N.E.` (Viteria, Cerniere, Ossidaz., Vernice, Marc.CE, Chiudiporta, Coord.chius, Gioco mm, Guar.term., Guar.batt., Din.Lib N, Din.Pr N, Scrocchi, Integrità).
  - **UES** (~17 col): dispositivo · tipo (Antipanico/Emergenza) · ante · costr · anno · matricola + checklist `P./N./N.E.` (Viteria, Cerniere, Ossidaz., Vernice, Marc.CE, Integrità, Din.Lib N, Din.Pr N, Scrocchi, Lun.Barra ≥60%, Alt.Barra mm).
  - **IDR/NSP**: lunghezza m · diametro mm · costr · anno · matricola.
- **Stato P./N./N.E.**: select colorato (verde / rosso / grigio) per ogni componente della checklist; legenda visibile in alto. Componente `PNESelect` riusabile.
- **3 bottoni operativi sotto la griglia** (specchio del file HTML originale, vedi `attached_assets/immagine_1777788354381.png`):
  - **Anteprima** (blu): apre `AnteprimaSchedaDialog` — modale full-screen con il verbale completo e toolbar 5 bottoni (Salva nel registro / Word / Modifica testi / Reset intestazioni / PDF). Usato per visionare il verbale e archiviarlo nello storico cliente con firma.
  - **Word — da lasciare sul posto** (verde): genera direttamente un `.doc` Office (mime `application/msword`, WordSection1 A4 landscape) leggendo l'`innerHTML` del verbale renderizzato in un nodo nascosto `<div style={{position:fixed,left:-99999}}>` che monta sempre `<VerbaleScheda />` con i dati correnti. NON apre la modale.
  - **PDF — per allegare alla fattura** (rosso): apre `window.open()` con stesso HTML del verbale + `@page A4 landscape` e lancia `window.print()` (l'utente sceglie "Salva come PDF" dal dialog di stampa nativo).
- **`VerbaleScheda` componente puro** (`components/anteprima-scheda/VerbaleScheda.tsx`, `forwardRef<HTMLDivElement>`): renderizza l'intero verbale (header ditta con timbro+logo, dati cliente, tabella tecnica, pillole riepilogo conformità, NOTA BENE rosso, dichiarazione D.M. 01/09/2021 gialla, firme tecnico+cliente affiancate). Riusato sia da `AnteprimaSchedaDialog` (nel modale) sia da `RegistroPage` (nel nodo nascosto per export Word/PDF diretti). Helpers esportati: `buildWordBlob(html, filename)`, `downloadBlob(blob, filename)`, `printHtmlInNewWindow(html, title)`, `VERBALE_DEFAULTS` (testi nota bene + dichiarazione).
- **Persistenza**: al salvataggio fa `PATCH /presidi/:id` per ogni presidio modificato (ubicazione/agente/kg/matricola/anno/scadenza), poi `POST /schede` con tutti gli interventi. I valori della checklist tecnica REI/UES vengono salvati nel campo `note` dell'intervento in formato strutturato `[Tipo • Vit:P. Cern:P. ... Manut:NESSUNA]` (visualizzati nel verbale stampato). Reindirizza a `/schede/:id` per firma + stampa Word/PDF.
- **Calcolo automatico scadenze**: usa `calcolaProssimaScadenza()` da `lib/normativa.ts` in base a tipo presidio + tipo operazione.

## Storico interventi (pagina `/storico`)

Lista flat di tutti gli interventi registrati (read-only, stampabile A4 landscape).

- **Sorgente dati**: `GET /api/interventi` → lista flat di tutti gli interventi (limit 500, ordine data desc) con join scheda+cliente. Ogni RIGA = 1 intervento (non 1 scheda).
- **Colonne**: N° progressivo · Data · Cliente · Codice presidio · Tipo · Operazione+Norma+Ubicazione · Tecnico · Esito (badge colorato: CONFORME/ANOMALIA/SCADUTO/N.C./N.V.) · Note · Prossima scadenza · azione "vai alla scheda".
- **Filtri**: ricerca libera (cliente/codice/ubicazione/tecnico/note), select cliente, select esito, range periodo (dal/al).
- **KPI riga**: totale interventi filtrati + conta conformi/anomalie/non-conformi.
- **Esportazione**: pulsante CSV (separatore `;`, BOM UTF-8 per Excel italiano) + pulsante Stampa.
- **Stampa "Registro Antincendio"** conforme D.M. 01/09/2021 art.5: `@page A4 landscape`, intestazione con dati ditta, periodo, cliente filtrato, KPI; box firma responsabile + firma titolare + timbro in coda. La sidebar e i controlli sono nascosti via `print:hidden`.
- **Storico automatico**: ogni nuova scheda firmata genera N righe nel registro (una per intervento) tramite gli snapshot in `interventi.*_snap` — il registro è il riflesso esatto di ciò che è stato salvato/firmato.

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
