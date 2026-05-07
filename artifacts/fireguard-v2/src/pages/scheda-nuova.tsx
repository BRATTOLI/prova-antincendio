import { useEffect, useState } from "react";
import { useLocation, useSearch, Link } from "wouter";
import { ChevronLeft, Save, Plus, Trash2, Calculator } from "lucide-react";
import { api, type Cliente, type Presidio, type Tecnico, esitoLabel } from "@/lib/api";
import { calcolaProssimaScadenza, OPERAZIONI_EST, type TipoOperazione } from "@/lib/normativa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

const ESITI = ["ok", "nc", "nd", "anom", "exp"] as const;

interface Riga {
  presidioId: number | null;
  esito: string;
  note: string;
  prossimaScadenza: string;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function SchedaNuovaPage() {
  const [, setLocation] = useLocation();
  const searchStr = useSearch();
  const params = new URLSearchParams(searchStr);
  const { toast } = useToast();

  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [tecnici, setTecnici] = useState<Tecnico[]>([]);
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [saving, setSaving] = useState(false);

  const [clienteId, setClienteId] = useState(params.get("clienteId") || "");
  const [data, setData] = useState(today());
  const [tecnico, setTecnico] = useState("");
  const [tipoScheda, setTipoScheda] = useState("Manutenzione semestrale");
  const [operazione, setOperazione] = useState("Verifica e controllo periodico");
  const [tipoOperazione, setTipoOperazione] = useState<TipoOperazione>("4.5");

  // Mantieni la descrizione testuale "operazione" sincronizzata col tipo selezionato
  // (l'utente può comunque sovrascriverla manualmente nel campo testo).
  useEffect(() => {
    const op = OPERAZIONI_EST.find(o => o.codice === tipoOperazione);
    if (op) setOperazione(op.label);
  }, [tipoOperazione]);
  const [norma, setNorma] = useState("UNI 9994-1");
  const [noteScheda, setNoteScheda] = useState("");

  const [righe, setRighe] = useState<Riga[]>([{ presidioId: null, esito: "ok", note: "", prossimaScadenza: "" }]);

  // Calcola la prossima scadenza per un presidio in base a data + tipo operazione
  function scadenzaPerPresidio(presidioId: number | null, dataInt: string, op: TipoOperazione): string {
    if (!presidioId || !dataInt) return "";
    const p = presidi.find(x => x.id === presidioId);
    if (!p) return "";
    return calcolaProssimaScadenza(dataInt, p.tipo, op);
  }

  useEffect(() => {
    api.clienti.list().then(setClienti).catch(() => {});
    api.tecnici.list().then(t => {
      const attivi = t.filter(x => x.attivo);
      setTecnici(attivi);
      if (attivi.length > 0 && !tecnico) setTecnico(attivi[0].nome);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (clienteId) {
      api.clienti.presidi(clienteId).then(setPresidi).catch(() => setPresidi([]));
      setRighe([{ presidioId: null, esito: "ok", note: "", prossimaScadenza: "" }]);
    } else {
      setPresidi([]);
    }
  }, [clienteId]);

  function updateRiga(i: number, patch: Partial<Riga>) {
    setRighe(rs => rs.map((r, idx) => {
      if (idx !== i) return r;
      const merged = { ...r, ...patch };
      // Se cambia il presidio e non c'è già una scadenza inserita a mano, calcolala
      if (patch.presidioId !== undefined && !patch.prossimaScadenza && !r.prossimaScadenza) {
        merged.prossimaScadenza = scadenzaPerPresidio(merged.presidioId, data, tipoOperazione);
      }
      return merged;
    }));
  }
  function addRiga() {
    setRighe(rs => [...rs, { presidioId: null, esito: "ok", note: "", prossimaScadenza: "" }]);
  }
  function removeRiga(i: number) {
    setRighe(rs => rs.length > 1 ? rs.filter((_, idx) => idx !== i) : rs);
  }
  function addAllPresidi() {
    setRighe(presidi.map(p => ({
      presidioId: p.id, esito: "ok", note: "",
      prossimaScadenza: calcolaProssimaScadenza(data, p.tipo, tipoOperazione),
    })));
  }
  function ricalcolaTutteScadenze() {
    setRighe(rs => rs.map(r => ({
      ...r,
      prossimaScadenza: scadenzaPerPresidio(r.presidioId, data, tipoOperazione) || r.prossimaScadenza,
    })));
    toast({ title: "Scadenze ricalcolate", description: `In base a ${tipoOperazione === "4.5" ? "controllo periodico" : tipoOperazione === "4.6" ? "revisione" : tipoOperazione === "4.7" ? "collaudo" : "operazione"} (${tipoOperazione})` });
  }

  async function handleSave() {
    if (!clienteId || !tecnico || righe.some(r => !r.presidioId)) {
      toast({ title: "Completa tutti i campi obbligatori", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const created = await api.schede.create({
        clienteId, data, tecnico, tipoScheda, operazione, norma, noteScheda,
        interventi: righe.map(r => ({
          presidioId: r.presidioId,
          esito: r.esito,
          note: r.note,
          prossimaScadenza: r.prossimaScadenza || null,
        })),
      });
      toast({ title: "Scheda creata" });
      setLocation(`/schede/${created.scheda.id}`);
    } catch (err) {
      toast({ title: (err as Error).message || "Errore durante il salvataggio", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/schede">
          <Button variant="ghost" size="sm" className="gap-1.5"><ChevronLeft className="w-4 h-4" />Schede</Button>
        </Link>
        <span className="text-muted-foreground">/</span>
        <span className="font-medium text-sm">Nuova scheda</span>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">Dati scheda</CardTitle></CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Cliente *</Label>
              <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={clienteId} onChange={e => setClienteId(e.target.value)} data-testid="select-cliente-scheda">
                <option value="">Seleziona...</option>
                {clienti.map(c => <option key={c.id} value={c.id}>{c.id} — {c.ragioneSociale}</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label>Data *</Label><Input type="date" value={data} onChange={e => setData(e.target.value)} data-testid="input-data-scheda" /></div>
            <div className="space-y-1"><Label>Tecnico *</Label>
              <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={tecnico} onChange={e => setTecnico(e.target.value)} data-testid="select-tecnico">
                <option value="">Seleziona...</option>
                {tecnici.map(t => <option key={t.id} value={t.nome}>{t.nome}</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label>Tipo scheda</Label><Input value={tipoScheda} onChange={e => setTipoScheda(e.target.value)} /></div>
            <div className="space-y-1">
              <Label>Tipo operazione (UNI 9994-1)</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={tipoOperazione}
                onChange={e => setTipoOperazione(e.target.value as TipoOperazione)}
                data-testid="select-tipo-operazione"
              >
                {OPERAZIONI_EST.map(op => (
                  <option key={op.codice} value={op.codice}>
                    att. {op.codice} — {op.label} ({op.periodicitaMesi >= 12 ? `${op.periodicitaMesi / 12} anni` : `${op.periodicitaMesi} mesi`})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2 space-y-1"><Label>Descrizione operazione</Label><Input value={operazione} onChange={e => setOperazione(e.target.value)} /></div>
            <div className="space-y-1"><Label>Norma</Label><Input value={norma} onChange={e => setNorma(e.target.value)} /></div>
            <div className="col-span-2 space-y-1"><Label>Note</Label>
              <textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={noteScheda} onChange={e => setNoteScheda(e.target.value)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-semibold">Interventi sui presidi ({righe.length})</CardTitle>
            <div className="flex gap-2">
              {righe.some(r => r.presidioId) && (
                <Button variant="outline" size="sm" onClick={ricalcolaTutteScadenze} data-testid="button-ricalcola-scadenze" title="Ricalcola la prossima scadenza in base al tipo operazione e alla norma del presidio">
                  <Calculator className="w-3.5 h-3.5 mr-1" />Ricalcola scadenze
                </Button>
              )}
              {presidi.length > 0 && (
                <Button variant="outline" size="sm" onClick={addAllPresidi} data-testid="button-add-all">Aggiungi tutti</Button>
              )}
              <Button variant="outline" size="sm" onClick={addRiga} disabled={!clienteId} data-testid="button-add-riga">
                <Plus className="w-3.5 h-3.5 mr-1" />Riga
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {!clienteId ? (
              <p className="text-sm text-muted-foreground text-center py-4">Seleziona un cliente per aggiungere gli interventi</p>
            ) : presidi.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Il cliente non ha presidi registrati</p>
            ) : (
              <div className="space-y-2">
                {righe.map((r, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-start p-2 border border-border rounded-md" data-testid={`riga-${i}`}>
                    <div className="col-span-12 sm:col-span-5">
                      <Label className="text-xs">Presidio *</Label>
                      <select className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs" value={r.presidioId ?? ""} onChange={e => updateRiga(i, { presidioId: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">Seleziona...</option>
                        {presidi.map(p => <option key={p.id} value={p.id}>{p.tipo} — {p.codice} {p.ubicazione ? `(${p.ubicazione})` : ""}</option>)}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <Label className="text-xs">Esito</Label>
                      <select className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs" value={r.esito} onChange={e => updateRiga(i, { esito: e.target.value })}>
                        {ESITI.map(e => <option key={e} value={e}>{esitoLabel[e]}</option>)}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <Label className="text-xs">Prossima scad.</Label>
                      <Input type="date" className="h-8 text-xs" value={r.prossimaScadenza} onChange={e => updateRiga(i, { prossimaScadenza: e.target.value })} />
                    </div>
                    <div className="col-span-3 sm:col-span-2">
                      <Label className="text-xs">Note</Label>
                      <Input className="h-8 text-xs" value={r.note} onChange={e => updateRiga(i, { note: e.target.value })} />
                    </div>
                    <div className="col-span-1 flex items-end justify-end h-full">
                      <button onClick={() => removeRiga(i)} className="p-1 rounded hover:bg-destructive/10 hover:text-destructive" data-testid={`button-remove-riga-${i}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Link href="/schede"><Button variant="outline">Annulla</Button></Link>
          <Button onClick={handleSave} disabled={saving || !clienteId || !tecnico} data-testid="button-save-scheda">
            <Save className="w-4 h-4 mr-2" />{saving ? "Salvataggio..." : "Salva scheda"}
          </Button>
        </div>
      </div>
    </div>
  );
}
