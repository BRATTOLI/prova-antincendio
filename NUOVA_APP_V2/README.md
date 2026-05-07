# NUOVA_APP_V2 — FireGuard Manager V2

Questa è la cartella principale del nuovo gestionale FireGuard V2.

Il codice sorgente si trova in: `artifacts/fireguard-v2/src/`

## Struttura
- `artifacts/fireguard-v2/src/` — codice React + Vite dell'applicazione
- `artifacts/fireguard-v2/src/pages/` — pagine principali (Dashboard, Clienti, Presidi, Registro, ecc.)
- `artifacts/fireguard-v2/src/components/` — componenti riutilizzabili
- `artifacts/fireguard-v2/src/lib/firebase.ts` — configurazione Firebase

## Tecnologie
- React 18 + TypeScript
- Vite (build tool)
- Tailwind CSS (stili)
- Firebase v10 (Auth + Firestore)
- Lucide React (icone)
- Recharts (grafici dashboard)
- Wouter (routing)

## Dati gestiti
- Clienti (anagrafica, CPI, contratti)
- Presidi antincendio (estintori, porte REI, idranti, ecc.)
- Registro interventi e manutenzioni
- Scadenzario automatico (UNI 9994-1:2024)
- QR Code per ogni presidio/cliente
- Targhette DYMO
- Rapporti Word/PDF

## Come avviare
```bash
pnpm --filter @workspace/fireguard-v2 run dev
```
