import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Plus, Download } from "lucide-react";
import { api, type Cliente } from "@/lib/api";
import StoricoClienteDialog from "@/components/StoricoClienteDialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { confirmDelete } from "@/lib/confirmDelete";

const TIPI = [
  "Condominio", "Industria/Artigianato", "Albergo", "Scuola", "Uffici",
  "Magazzino", "Ospedale", "Negozio", "Officina", "Ristorante",
  "Museo", "Chiesa", "Piscina", "Palestra", "Altro",
];

type FormState = {
  id: string; ragioneSociale: string; indirizzo: string; cap: string;
  comune: string; paese: string; referente: string; telefono: string;
  email: string; piva: string; cciaa: string; tipo: string; stato: string;
  cpiNumero: string; cpiScadenza: string; contrattoNumero: string;
  contrattoScadenza: string; note: string;
};

const EMPTY_FORM: FormState = {
  id: "", ragioneSociale: "", indirizzo: "", cap: "", comune: "", paese: "",
  referente: "", telefono: "", email: "", piva: "", cciaa: "", tipo: "",
  stato: "Attivo", cpiNumero: "", cpiScadenza: "", contrattoNumero: "",
  contrattoScadenza: "", note: "",
};

function formatDateIT(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" });
  } catch { return "—"; }
}

function cpiColor(iso: string | null | undefined): string {
  if (!iso) return "#2d6a12";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "#2d6a12";
  const days = (d.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  if (days < 0) return "#9b1c1c";
  if (days < 60) return "#b45309";
  return "#2d6a12";
}

export default function ClientiPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Cliente | null>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [storicoCli, setStoricoCli] = useState<Cliente | null>(null);

  useEffect(() => {
    api.clienti.list().then(setClienti).catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clienti;
    return clienti.filter(c =>
      c.ragioneSociale.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      (c.referente || "").toLowerCase().includes(q) ||
      (c.indirizzo || "").toLowerCase().includes(q) ||
      (c.comune || "").toLowerCase().includes(q)
    );
  }, [clienti, search]);

  function openNew() { setEditing(null); setShowDialog(true); }
  function openEdit(c: Cliente) { setEditing(c); setShowDialog(true); }

  async function handleDelete(c: Cliente) {
    if (!confirmDelete(`Eliminare il cliente "${c.ragioneSociale}" (${c.id})?\nVerranno rimossi anche tutti i suoi presidi, schede e interventi.`)) return;
    try {
      await api.clienti.delete(c.id);
      setClienti(prev => prev.filter(x => x.id !== c.id));
      toast({ title: "Cliente eliminato" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore eliminazione", variant: "destructive" });
    }
  }

  function handleSaved(c: Cliente, mode: "create" | "update") {
    setClienti(prev =>
      mode === "create" ? [...prev, c] : prev.map(x => x.id === c.id ? c : x)
    );
    setShowDialog(false);
  }

  function comingSoon(label: string) {
    toast({ title: `${label}`, description: "Funzione in arrivo nella prossima release." });
  }

  return (
    <div className="p-4 w-full">
      {/* Card header in stile originale */}
      <div className="bg-card border border-card-border rounded-lg shadow-sm">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <span className="text-base font-semibold flex items-center gap-2">
            <span aria-hidden>👥</span> Anagrafica clienti
            <span className="text-xs text-muted-foreground font-normal ml-2">({clienti.length} totali)</span>
          </span>
          <div className="flex gap-2">
            <Button onClick={openNew} className="bg-[#C0392B] hover:bg-[#a32d2d] text-white" data-testid="button-new-cliente">
              <Plus className="w-4 h-4 mr-1" /> Nuovo cliente
            </Button>
            <Button onClick={() => setLocation("/import-excel")} className="bg-[#1A4F8A] hover:bg-[#143d6d] text-white" data-testid="button-import-excel">
              <Download className="w-4 h-4 mr-1" /> Import da Excel
            </Button>
          </div>
        </div>

        {/* Search bar */}
        <div className="px-4 pt-3 pb-2">
          <Input
            placeholder="Filtra per nome, codice, referente, indirizzo o comune..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="max-w-md"
            data-testid="input-search-clienti"
          />
        </div>

        {/* Tabella — righe compatte come HTML originale */}
        <div className="overflow-x-auto p-2">
          <table className="w-full text-[12px] border-collapse fg-clienti-table">
            <thead>
              <tr className="bg-[#f3f5f8] text-[#1A4F8A]">
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Codice</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Ragione sociale</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Indirizzo</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Referente</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Tel.</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">CPI scadenza</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Presidi</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Stato</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">QR Registro</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Storico</th>
                <th className="text-left px-2 py-1.5 border-b border-border font-semibold">Azioni</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={11} className="text-center text-muted-foreground py-10">
                  {search ? "Nessun cliente trovato" : "Nessun cliente registrato. Clicca \"+ Nuovo cliente\" per iniziare."}
                </td></tr>
              )}
              {filtered.map(c => {
                const stato = (c.stato || "Attivo").toLowerCase();
                const statoOk = stato === "attivo" || stato === "ok";
                return (
                  <tr key={c.id} className="border-b border-border hover:bg-accent/40 [&>td]:whitespace-nowrap" data-testid={`row-cliente-${c.id}`}>
                    <td className="px-2 py-0.5 align-middle"><strong>{c.id}</strong></td>
                    <td className="px-2 py-0.5 align-middle !whitespace-normal w-[28%]">
                      <button
                        className="text-[#1A4F8A] font-semibold hover:underline text-left leading-tight"
                        onClick={() => setLocation(`/clienti/${c.id}`)}
                        title="Clicca per vedere i presidi"
                      >
                        {c.ragioneSociale}
                      </button>
                    </td>
                    <td className="px-2 py-0.5 align-middle text-[11px] text-muted-foreground !whitespace-normal w-[22%] leading-tight">
                      {c.indirizzo || "—"}
                    </td>
                    <td className="px-2 py-0.5 align-middle">{c.referente || "—"}</td>
                    <td className="px-2 py-0.5 align-middle">{c.telefono || "—"}</td>
                    <td className="px-2 py-0.5 align-middle font-semibold" style={{ color: cpiColor(c.cpiScadenza) }}>
                      {formatDateIT(c.cpiScadenza)}
                    </td>
                    <td className="px-2 py-0.5 align-middle">
                      <button
                        className="text-[#1A4F8A] font-semibold hover:underline"
                        onClick={() => setLocation(`/clienti/${c.id}`)}
                        title="Vedi presidi"
                      >
                        {c.numeroPresidi ?? 0} →
                      </button>
                    </td>
                    <td className="px-2 py-0.5 align-middle">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          statoOk ? "bg-[#e8f5e9] text-[#1b5e20]" : "bg-[#fff3cd] text-[#856404]"
                        }`}
                      >
                        {c.stato || "Attivo"}
                      </span>
                    </td>
                    <td className="px-2 py-0.5 align-middle">
                      <button
                        className="px-1.5 py-0.5 text-[11px] rounded border border-border bg-card hover:bg-accent"
                        onClick={() => setLocation(`/qrcode?cliente=${encodeURIComponent(c.id)}`)}
                        title="Genera QR registro per il cliente"
                        data-testid={`button-qr-${c.id}`}
                      >
                        📱 QR
                      </button>
                    </td>
                    <td className="px-2 py-0.5 align-middle">
                      <button
                        className="px-1.5 py-0.5 text-[11px] rounded border"
                        style={{ background: "#e8f0fe", borderColor: "#aac4f7", color: "#1a3f8a" }}
                        onClick={() => setStoricoCli(c)}
                        title="Storico completo interventi"
                        data-testid={`button-storico-${c.id}`}
                      >
                        📋 Storico
                      </button>
                    </td>
                    <td className="px-2 py-0.5 align-middle">
                      <div className="flex gap-1 flex-nowrap items-center">
                        <button
                          className="px-1.5 py-0.5 text-[11px] rounded border leading-none"
                          style={{ background: "#e8f5e9", borderColor: "#a5d6a7", color: "#1b5e20" }}
                          onClick={() => comingSoon("Report annuale")}
                          title="Report annuale per il cliente"
                          data-testid={`button-report-${c.id}`}
                        >
                          📊
                        </button>
                        <button
                          className="px-1.5 py-0.5 text-[11px] rounded text-white bg-[#C0392B] hover:bg-[#a32d2d] leading-none"
                          onClick={() => openEdit(c)}
                          title="Modifica cliente"
                          data-testid={`button-edit-${c.id}`}
                        >
                          ✏️ Modifica
                        </button>
                        <button
                          className="px-1.5 py-0.5 text-[11px] rounded border leading-none"
                          style={{ background: "#fff0f0", borderColor: "#f5c6cb", color: "#9b1c1c" }}
                          onClick={() => handleDelete(c)}
                          title="Elimina cliente"
                          data-testid={`button-delete-${c.id}`}
                        >
                          🗑️
                        </button>
                        <button
                          className="px-1.5 py-0.5 text-[11px] rounded border leading-none"
                          style={{ background: "#fff3cd", borderColor: "#ffc107", color: "#856404" }}
                          onClick={() => comingSoon("Unisci cliente")}
                          title="Unisci in altro cliente"
                        >
                          🔀
                        </button>
                        <button
                          className="px-1.5 py-0.5 text-[11px] rounded border leading-none"
                          style={{ background: "#f0fdf4", borderColor: "#86efac", color: "#166534" }}
                          onClick={() => comingSoon("Elimina presidi duplicati")}
                          title="Elimina presidi duplicati"
                        >
                          🧹
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ClienteDialog
        open={showDialog}
        editing={editing}
        onClose={() => setShowDialog(false)}
        onSaved={handleSaved}
      />

      <StoricoClienteDialog
        open={!!storicoCli}
        clienteId={storicoCli?.id || ""}
        clienteNome={storicoCli?.ragioneSociale || ""}
        onClose={() => setStoricoCli(null)}
      />
    </div>
  );
}

function ClienteDialog({
  open, editing, onClose, onSaved,
}: {
  open: boolean;
  editing: Cliente | null;
  onClose: () => void;
  onSaved: (c: Cliente, mode: "create" | "update") => void;
}) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        id: editing.id,
        ragioneSociale: editing.ragioneSociale,
        indirizzo: editing.indirizzo || "",
        cap: editing.cap || "",
        comune: editing.comune || "",
        paese: editing.paese || "",
        referente: editing.referente || "",
        telefono: editing.telefono || "",
        email: editing.email || "",
        piva: editing.piva || "",
        cciaa: editing.cciaa || "",
        tipo: editing.tipo || "",
        stato: editing.stato || "Attivo",
        cpiNumero: editing.cpiNumero || "",
        cpiScadenza: (editing.cpiScadenza || "").slice(0, 10),
        contrattoNumero: editing.contrattoNumero || "",
        contrattoScadenza: (editing.contrattoScadenza || "").slice(0, 10),
        note: editing.note || "",
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, editing]);

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(f => ({ ...f, [k]: v }));
  }

  async function handleSave() {
    if (!form.ragioneSociale.trim()) {
      toast({ title: "Ragione sociale obbligatoria", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<Cliente> = {
        ...form,
        cpiScadenza: form.cpiScadenza || null,
        contrattoScadenza: form.contrattoScadenza || null,
      };
      if (editing) {
        const updated = await api.clienti.update(editing.id, payload);
        onSaved(updated, "update");
        toast({ title: "Cliente aggiornato" });
      } else {
        const created = await api.clienti.create({
          ...payload,
          id: form.id.trim() || undefined,
        } as Partial<Cliente>);
        onSaved(created, "create");
        toast({ title: "Cliente aggiunto" });
      }
    } catch (err) {
      toast({ title: (err as Error).message || "Errore di salvataggio", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? `Modifica cliente · ${editing.id}` : "Nuovo cliente"}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3 py-2">
          <div className="col-span-2 space-y-1">
            <Label>Ragione sociale *</Label>
            <Input value={form.ragioneSociale} onChange={e => set("ragioneSociale", e.target.value)} placeholder="Azienda Srl" data-testid="input-ragione-sociale" />
          </div>
          <div className="space-y-1">
            <Label>Codice {editing ? "" : "(auto se vuoto)"}</Label>
            <Input value={form.id} disabled={!!editing} onChange={e => set("id", e.target.value)} placeholder="CLI-001" />
          </div>
          <div className="space-y-1">
            <Label>Tipo attività</Label>
            <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.tipo} onChange={e => set("tipo", e.target.value)}>
              <option value="">Seleziona...</option>
              {TIPI.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="col-span-2 space-y-1"><Label>Indirizzo</Label><Input value={form.indirizzo} onChange={e => set("indirizzo", e.target.value)} placeholder="Via Roma 1" /></div>
          <div className="space-y-1"><Label>CAP</Label><Input value={form.cap} onChange={e => set("cap", e.target.value)} placeholder="70032" /></div>
          <div className="space-y-1"><Label>Comune</Label><Input value={form.comune} onChange={e => set("comune", e.target.value)} placeholder="Bitonto" /></div>
          <div className="space-y-1"><Label>Paese / Provincia</Label><Input value={form.paese} onChange={e => set("paese", e.target.value)} placeholder="BA" /></div>
          <div className="space-y-1"><Label>P.IVA</Label><Input value={form.piva} onChange={e => set("piva", e.target.value)} /></div>
          <div className="space-y-1"><Label>CCIAA</Label><Input value={form.cciaa} onChange={e => set("cciaa", e.target.value)} /></div>
          <div className="space-y-1"><Label>Referente</Label><Input value={form.referente} onChange={e => set("referente", e.target.value)} /></div>
          <div className="space-y-1"><Label>Telefono</Label><Input value={form.telefono} onChange={e => set("telefono", e.target.value)} /></div>
          <div className="col-span-2 space-y-1"><Label>Email</Label><Input type="email" value={form.email} onChange={e => set("email", e.target.value)} /></div>
          <div className="space-y-1"><Label>N° CPI</Label><Input value={form.cpiNumero} onChange={e => set("cpiNumero", e.target.value)} /></div>
          <div className="space-y-1"><Label>Scadenza CPI</Label><Input type="date" value={form.cpiScadenza} onChange={e => set("cpiScadenza", e.target.value)} /></div>
          <div className="space-y-1"><Label>N° Contratto</Label><Input value={form.contrattoNumero} onChange={e => set("contrattoNumero", e.target.value)} /></div>
          <div className="space-y-1"><Label>Scadenza Contratto</Label><Input type="date" value={form.contrattoScadenza} onChange={e => set("contrattoScadenza", e.target.value)} /></div>
          <div className="space-y-1">
            <Label>Stato</Label>
            <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.stato} onChange={e => set("stato", e.target.value)}>
              <option value="Attivo">Attivo</option>
              <option value="Sospeso">Sospeso</option>
              <option value="Cessato">Cessato</option>
            </select>
          </div>
          <div className="col-span-2 space-y-1"><Label>Note</Label><textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={form.note} onChange={e => set("note", e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annulla</Button>
          <Button onClick={handleSave} disabled={saving || !form.ragioneSociale.trim()} data-testid="button-save-cliente">
            {saving ? "Salvataggio..." : editing ? "Aggiorna cliente" : "Salva"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
