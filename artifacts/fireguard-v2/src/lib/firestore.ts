import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  Timestamp,
  serverTimestamp,
  QueryConstraint,
} from "firebase/firestore";
import { db } from "./firebase";

export type TipoPresidio = "EST" | "REI" | "IDR" | "NSP" | "EM" | "RIV" | "HYD" | "SPR";
export type EsitoIntervento = "OK" | "NON_CONFORME" | "DA_RIPETERE";

export interface Cliente {
  id: string;
  codice: string;
  ragioneSociale: string;
  indirizzo: string;
  cap: string;
  citta: string;
  provincia: string;
  referente: string;
  telefono: string;
  email: string;
  tipoAttivita: string;
  scadenzaCpi: string | null;
  note: string;
  createdAt?: Timestamp;
}

export interface Presidio {
  id: string;
  codice: string;
  tipo: TipoPresidio;
  clienteId: string;
  ubicazione: string;
  matricola: string;
  annoProduzione: number;
  fineVita: string;
  scadenzaSemestrale: string;
  ultimaManutenzione: string | null;
  note: string;
  createdAt?: Timestamp;
}

export interface Intervento {
  id: string;
  data: string;
  clienteId: string;
  presidioId: string | null;
  operazione: string;
  tecnico: string;
  esito: EsitoIntervento;
  note: string;
  createdAt?: Timestamp;
}

export interface Ditta {
  ragioneSociale: string;
  indirizzo: string;
  pIva: string;
  telefono: string;
  email: string;
  tecnici: string[];
  timbro: string;
}

export function subscribeClienti(cb: (data: Cliente[]) => void) {
  return onSnapshot(
    query(collection(db, "clienti"), orderBy("ragioneSociale")),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Cliente))),
    () => cb([])
  );
}

export function subscribePresidi(cb: (data: Presidio[]) => void, clienteId?: string) {
  const constraints: QueryConstraint[] = clienteId
    ? [where("clienteId", "==", clienteId)]
    : [];
  return onSnapshot(
    query(collection(db, "presidi"), ...constraints),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Presidio))),
    () => cb([])
  );
}

export function subscribeInterventi(cb: (data: Intervento[]) => void, clienteId?: string) {
  const constraints: QueryConstraint[] = clienteId
    ? [where("clienteId", "==", clienteId), orderBy("data", "desc")]
    : [orderBy("data", "desc")];
  return onSnapshot(
    query(collection(db, "interventi"), ...constraints),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Intervento))),
    () => cb([])
  );
}

export function subscribeDitta(cb: (data: Ditta | null) => void) {
  return onSnapshot(
    doc(db, "config", "ditta"),
    (snap) => cb(snap.exists() ? (snap.data() as Ditta) : null),
    () => cb(null)
  );
}

export async function addCliente(data: Omit<Cliente, "id" | "createdAt">) {
  return addDoc(collection(db, "clienti"), { ...data, createdAt: serverTimestamp() });
}

export async function updateCliente(id: string, data: Partial<Cliente>) {
  return updateDoc(doc(db, "clienti", id), data);
}

export async function deleteCliente(id: string) {
  return deleteDoc(doc(db, "clienti", id));
}

export async function getCliente(id: string): Promise<Cliente | null> {
  const snap = await getDoc(doc(db, "clienti", id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Cliente) : null;
}

export async function addPresidio(data: Omit<Presidio, "id" | "createdAt">) {
  return addDoc(collection(db, "presidi"), { ...data, createdAt: serverTimestamp() });
}

export async function updatePresidio(id: string, data: Partial<Presidio>) {
  return updateDoc(doc(db, "presidi", id), data);
}

export async function deletePresidio(id: string) {
  return deleteDoc(doc(db, "presidi", id));
}

export async function addIntervento(data: Omit<Intervento, "id" | "createdAt">) {
  return addDoc(collection(db, "interventi"), { ...data, createdAt: serverTimestamp() });
}

export async function updateIntervento(id: string, data: Partial<Intervento>) {
  return updateDoc(doc(db, "interventi", id), data);
}

export async function deleteIntervento(id: string) {
  return deleteDoc(doc(db, "interventi", id));
}

export async function saveDitta(data: Ditta) {
  return updateDoc(doc(db, "config", "ditta"), data).catch(() =>
    addDoc(collection(db, "config"), data)
  );
}

export async function setDitta(data: Ditta) {
  const { setDoc } = await import("firebase/firestore");
  return setDoc(doc(db, "config", "ditta"), data);
}

export const tipoPresidioLabel: Record<TipoPresidio, string> = {
  EST: "Estintore",
  REI: "Porta REI",
  IDR: "Idrante",
  NSP: "Naspo",
  EM: "Emergenza",
  RIV: "Rivelatore",
  HYD: "Hydrant",
  SPR: "Sprinkler",
};

export const esitoLabel: Record<EsitoIntervento, string> = {
  OK: "Conforme",
  NON_CONFORME: "Non conforme",
  DA_RIPETERE: "Da ripetere",
};
