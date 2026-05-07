import { useEffect, useRef, useState } from "react";
import { confirmDelete } from "@/lib/confirmDelete";
import { Save, Plus, Trash2, Upload, X, Database, FileJson, FileSpreadsheet, Moon, Sun, Monitor, UploadCloud, AlertTriangle } from "lucide-react";
import { useTheme } from "next-themes";
import * as XLSX from "xlsx";
import { api, type Ditta, type Tecnico, type BackupPayload } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export default function ImpostazioniPage() {
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<"json" | "xlsx" | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [importingStorici, setImportingStorici] = useState(false);
  const [recuperandoAnagrafica, setRecuperandoAnagrafica] = useState(false);
  const [sincronizzandoScadenze, setSincronizzandoScadenze] = useState(false);

  async function handleSincronizzaScadenze() {
    if (!confirmDelete(
      "Vuoi propagare ai presidi la data dell'ultima manutenzione e la prossima scadenza, prendendole dagli interventi storici?\n\nServe per popolare il calendario con le manutenzioni programmate dei presidi importati dai PDF storici."
    )) return;
    setSincronizzandoScadenze(true);
    try {
      const r = await api.admin.sincronizzaScadenzePresidi();
      toast({
        title: "Scadenze sincronizzate",
        description: `${r.aggiornati} presidi aggiornati con ultima manutenzione e prossima scadenza.`,
      });
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      toast({
        title: "Errore sincronizzazione scadenze",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setSincronizzandoScadenze(false);
    }
  }
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  async function handleRecuperaAnagrafica() {
    if (!confirmDelete(
      "Vuoi recuperare l'anagrafica dei presidi (agente estinguente, kg, kg totale, costruttore) dal file HTML originale?\n\nL'operazione AGGIORNA solo i campi vuoti dei presidi esistenti, lasciando intatto tutto il resto."
    )) return;
    setRecuperandoAnagrafica(true);
    try {
      const r = await api.admin.recuperaAnagraficaPresidi();
      toast({
        title: "Anagrafica recuperata",
        description: `${r.aggiornati} presidi aggiornati (${r.saltati} saltati).`,
      });
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      toast({
        title: "Errore recupero anagrafica",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setRecuperandoAnagrafica(false);
    }
  }

  async function handleImportStorici() {
    if (!confirmDelete(
      "Vuoi recuperare tutti gli interventi storici (schede di manutenzione + interventi sui presidi) dal file HTML originale di Brattoli?\n\nL'operazione AGGIUNGE i dati senza cancellare nulla. Le schede già presenti vengono saltate (puoi rilanciare in sicurezza)."
    )) return;

    setImportingStorici(true);
    try {
      const res = await api.admin.importStorici();
      toast({
        title: "Storici recuperati",
        description: `${res.schedeCreate} schede e ${res.interventiCreati} interventi aggiunti${res.schedeSaltate > 0 ? ` (${res.schedeSaltate} già presenti saltate)` : ""}.`,
      });
      setTimeout(() => window.location.reload(), 2000);
    } catch (err) {
      toast({
        title: "Errore recupero storici",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setImportingStorici(false);
    }
  }
  const [form, setForm] = useState<Partial<Ditta>>({});
  const [tecnici, setTecnici] = useState<Tecnico[]>([]);
  const [newTecnico, setNewTecnico] = useState({ nome: "", qualifica: "", abilitazioneDm37: "" });
  const timbroInputRef = useRef<HTMLInputElement | null>(null);

  async function handleBackupJson() {
    setExporting("json");
    try {
      // Apre direttamente il download (cookie session è same-origin)
      const a = document.createElement("a");
      a.href = api.backup.url();
      a.download = `fireguard-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast({ title: "Download backup JSON avviato" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore export", variant: "destructive" });
    } finally {
      setTimeout(() => setExporting(null), 800);
    }
  }

  async function handleBackupXlsx() {
    setExporting("xlsx");
    try {
      const data: BackupPayload = await api.backup.fetchJson();
      const wb = XLSX.utils.book_new();
      // Sheet "Meta"
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([data.meta]), "Meta");
      // Una sheet per ogni tabella (limite Excel: 31 char nome sheet)
      const sheets: [string, unknown[]][] = [
        ["Ditta", data.ditta],
        ["Tecnici", data.tecnici],
        ["Utenti", data.utenti],
        ["Clienti", data.clienti],
        ["Presidi", data.presidi],
        ["Presidi REI", data.presidi_rei_dettagli],
        ["Presidi UES", data.presidi_ues_dettagli],
        ["Schede manutenzione", data.schede_manutenzione],
        ["Interventi", data.interventi],
        ["Ricambi", data.ricambi],
        ["Preventivi", data.preventivi],
        ["Preventivi voci", data.preventivi_voci],
      ];
      for (const [name, rows] of sheets) {
        const arr = (rows as unknown[]).length > 0 ? rows : [{ _vuoto: "Nessun dato" }];
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(arr as Record<string, unknown>[]), name.slice(0, 31));
      }
      XLSX.writeFile(wb, `fireguard-backup-${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast({ title: "Download backup Excel completato" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore export Excel", variant: "destructive" });
    } finally {
      setExporting(null);
    }
  }

  function onTimbroFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Seleziona un file immagine (PNG/JPG)", variant: "destructive" });
      return;
    }
    if (file.size > 1_500_000) {
      toast({ title: "Immagine troppo grande (max ~1.5 MB)", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const b64 = String(e.target?.result || "");
      setForm(f => ({ ...f, timbroBase64: b64 }));
      toast({ title: "Timbro caricato — ricordati di salvare" });
    };
    reader.readAsDataURL(file);
  }

  useEffect(() => {
    api.ditta.get().then(setForm).catch(() => {});
    api.tecnici.list().then(setTecnici).catch(() => {});
  }, []);

  function set(k: keyof Ditta, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function addTecnico() {
    if (!newTecnico.nome.trim()) return;
    try {
      const created = await api.tecnici.create({
        nome: newTecnico.nome.trim(),
        qualifica: newTecnico.qualifica,
        abilitazioneDm37: newTecnico.abilitazioneDm37,
        attivo: true,
      });
      setTecnici(prev => [...prev, created]);
      setNewTecnico({ nome: "", qualifica: "", abilitazioneDm37: "" });
      toast({ title: "Tecnico aggiunto" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    }
  }

  async function removeTecnico(id: number) {
    if (!confirmDelete("Rimuovere questo tecnico dall'organico?")) return;
    try {
      await api.tecnici.delete(id);
      setTecnici(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      toast({ title: (err as Error).message || "Errore", variant: "destructive" });
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await api.ditta.update(form);
      setForm(updated);
      toast({ title: "Impostazioni salvate" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore durante il salvataggio", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold">Impostazioni</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Configurazione ditta, tecnici, aspetto e backup</p>
      </div>

      <div className="space-y-6">
        {/* Aspetto / Tema */}
        <Card>
          <CardHeader className="pb-4"><CardTitle className="text-sm font-semibold">Aspetto</CardTitle></CardHeader>
          <CardContent>
            <Label className="text-xs">Modalità colore</Label>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {[
                { val: "light",  label: "Chiara",  Icon: Sun },
                { val: "dark",   label: "Scura",   Icon: Moon },
                { val: "system", label: "Sistema", Icon: Monitor },
              ].map(({ val, label, Icon }) => {
                const active = theme === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTheme(val)}
                    data-testid={`button-theme-${val}`}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1.5 p-3 border rounded-md transition-colors",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-input bg-background hover:bg-accent",
                    )}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-xs font-medium">{label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              La modalità scura riduce l'affaticamento visivo in scantinati o in condizioni di scarsa luce.
            </p>
          </CardContent>
        </Card>

        {/* Backup dati */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Database className="w-4 h-4" />
              Backup dati
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              Esporta l'intero database (clienti, presidi, schede, interventi, ricambi e preventivi) in un unico file.
              Le foto delle anomalie sono escluse per dimensione.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                variant="outline"
                onClick={handleBackupXlsx}
                disabled={exporting !== null}
                data-testid="button-backup-xlsx"
                className="flex-1 sm:flex-none"
              >
                <FileSpreadsheet className="w-4 h-4 mr-2" />
                {exporting === "xlsx" ? "Generazione..." : "Esporta Excel (.xlsx)"}
              </Button>
              <Button
                variant="outline"
                onClick={handleBackupJson}
                disabled={exporting !== null}
                data-testid="button-backup-json"
                className="flex-1 sm:flex-none"
              >
                <FileJson className="w-4 h-4 mr-2" />
                {exporting === "json" ? "Avvio..." : "Esporta JSON"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Suggerimento: salva il backup mensilmente su un disco esterno o cloud.
            </p>

            <div className="mt-5 pt-5 border-t">
              <p className="text-xs font-semibold text-foreground mb-1">Ripristina backup JSON</p>
              <p className="text-xs text-muted-foreground mb-3">
                Carica un file <code>.json</code> esportato da questo software per <b>sovrascrivere completamente</b> tutti i dati
                (clienti, presidi, schede, interventi, ricambi, preventivi). Le credenziali di accesso vengono mantenute.
                Operazione irreversibile — assicurati di avere un backup recente.
              </p>
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (!confirmDelete(`Stai per SOVRASCRIVERE tutti i dati di questo database con il contenuto di "${file.name}". I dati attuali andranno persi. Vuoi procedere?`)) return;
                  setRestoring(true);
                  try {
                    const text = await file.text();
                    const payload = JSON.parse(text);
                    const res = await api.backup.restore(payload);
                    const tot = Object.entries(res.stats).map(([k, v]) => `${k}: ${v}`).join(", ");
                    toast({ title: "Ripristino completato", description: tot });
                    setTimeout(() => window.location.reload(), 1500);
                  } catch (err) {
                    toast({ title: "Errore ripristino", description: (err as Error).message, variant: "destructive" });
                  } finally {
                    setRestoring(false);
                  }
                }}
                data-testid="input-restore-file"
              />
              <Button
                variant="outline"
                onClick={() => restoreInputRef.current?.click()}
                disabled={restoring}
                data-testid="button-restore-json"
                className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <UploadCloud className="w-4 h-4 mr-2" />
                {restoring ? "Ripristino in corso..." : "Carica e ripristina backup JSON"}
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card className="border-amber-500/40">
          <CardHeader className="pb-4">
            <CardTitle className="text-sm font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-2">
              <UploadCloud className="w-4 h-4" />
              Recupero storici dal file HTML originale
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              Aggiunge al database <b>29 schede di manutenzione e 269 interventi</b> recuperati dal
              file HTML originale di Brattoli (REG_DATA). I dati vengono <b>solo aggiunti</b>:
              clienti e presidi attuali restano intatti, e le schede già importate vengono saltate
              (puoi cliccare anche più volte in sicurezza).
            </p>
            <Button
              variant="outline"
              onClick={handleImportStorici}
              disabled={importingStorici}
              data-testid="button-import-storici"
              className="border-amber-500/60 text-amber-700 hover:bg-amber-500/10 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300"
            >
              <UploadCloud className="w-4 h-4 mr-2" />
              {importingStorici ? "Recupero in corso..." : "Recupera storici dal file HTML"}
            </Button>
          </CardContent>
        </Card>
        <Card className="border-amber-500/40">
          <CardHeader className="pb-4">
            <CardTitle className="text-sm font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-2">
              <UploadCloud className="w-4 h-4" />
              Recupero anagrafica presidi (agente, kg, costruttore)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              Riempie i campi <b>agente estinguente, peso kg, peso totale, costruttore</b> dei
              presidi importati da Excel partendo dal file HTML originale di Brattoli. Aggiorna
              <b> solo i campi vuoti</b>: i valori già presenti non vengono toccati.
            </p>
            <Button
              variant="outline"
              onClick={handleRecuperaAnagrafica}
              disabled={recuperandoAnagrafica}
              data-testid="button-recupera-anagrafica"
              className="border-amber-500/60 text-amber-700 hover:bg-amber-500/10 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300"
            >
              <UploadCloud className="w-4 h-4 mr-2" />
              {recuperandoAnagrafica ? "Recupero in corso..." : "Recupera anagrafica presidi"}
            </Button>
          </CardContent>
        </Card>

        <Card className="border-amber-500/40">
          <CardHeader className="pb-4">
            <CardTitle className="text-sm font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-2">
              <UploadCloud className="w-4 h-4" />
              Sincronizza scadenze presidi dal calendario interventi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              Per ogni presidio prende l'ultimo intervento registrato e ne ricopia la
              <b> data manutenzione</b> e la <b>prossima scadenza</b>. Serve per popolare
              il <b>calendario manutenzioni</b> della dashboard con i presidi importati dai
              PDF storici (che altrimenti rimangono senza data programmata).
            </p>
            <Button
              variant="outline"
              onClick={handleSincronizzaScadenze}
              disabled={sincronizzandoScadenze}
              data-testid="button-sincronizza-scadenze"
              className="border-amber-500/60 text-amber-700 hover:bg-amber-500/10 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300"
            >
              <UploadCloud className="w-4 h-4 mr-2" />
              {sincronizzandoScadenze ? "Sincronizzo..." : "Sincronizza scadenze presidi"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4"><CardTitle className="text-sm font-semibold">Dati aziendali</CardTitle></CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-4">
            <div className="col-span-2 space-y-1.5"><Label>Ragione sociale</Label><Input value={form.ragioneSociale ?? ""} onChange={e => set("ragioneSociale", e.target.value)} placeholder="3E di Brattoli Pasquale" data-testid="input-ragione-sociale-ditta" /></div>
            <div className="col-span-2 space-y-1.5"><Label>Indirizzo</Label><Input value={form.indirizzo ?? ""} onChange={e => set("indirizzo", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Città</Label><Input value={form.citta ?? ""} onChange={e => set("citta", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Telefono</Label><Input value={form.telefono ?? ""} onChange={e => set("telefono", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Cellulare</Label><Input value={form.cellulare ?? ""} onChange={e => set("cellulare", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Email</Label><Input type="email" value={form.email ?? ""} onChange={e => set("email", e.target.value)} /></div>
            <div className="col-span-2 space-y-1.5"><Label>Sito web</Label><Input value={form.web ?? ""} onChange={e => set("web", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Partita IVA</Label><Input value={form.piva ?? ""} onChange={e => set("piva", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>CCIAA</Label><Input value={form.cciaa ?? ""} onChange={e => set("cciaa", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>DM 37/08</Label><Input value={form.dm37 ?? ""} onChange={e => set("dm37", e.target.value)} /></div>
            <div className="col-span-2 space-y-1.5"><Label>Certificazioni</Label>
              <textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={form.certificazioni ?? ""} onChange={e => set("certificazioni", e.target.value)} />
            </div>
            <div className="col-span-2 space-y-1.5"><Label>Logo URL</Label><Input value={form.logoUrl ?? ""} onChange={e => set("logoUrl", e.target.value)} placeholder="https://..." /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-sm font-semibold">Timbro / Firma tecnico</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              PNG/JPG con sfondo bianco consigliato — verrà stampato automaticamente su tutte le schede manutenzione.
            </p>
            <div className="border border-dashed rounded-lg p-4 flex flex-col items-center justify-center gap-3 bg-muted/20" style={{ minHeight: 140 }}>
              {form.timbroBase64 ? (
                <img src={form.timbroBase64} alt="Timbro" style={{ maxHeight: 110, maxWidth: 220, objectFit: "contain" }} data-testid="img-timbro-preview" />
              ) : (
                <span className="text-xs text-muted-foreground">Nessun timbro caricato</span>
              )}
            </div>
            <div className="flex gap-2 mt-3">
              <input
                ref={timbroInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="hidden"
                onChange={e => { onTimbroFile(e.target.files?.[0] ?? null); if (e.target) e.target.value = ""; }}
                data-testid="input-timbro-file"
              />
              <Button variant="outline" size="sm" onClick={() => timbroInputRef.current?.click()} data-testid="button-upload-timbro">
                <Upload className="w-4 h-4 mr-2" />Carica immagine
              </Button>
              {form.timbroBase64 && (
                <Button variant="outline" size="sm" onClick={() => setForm(f => ({ ...f, timbroBase64: "" }))} className="text-destructive hover:text-destructive" data-testid="button-remove-timbro">
                  <X className="w-4 h-4 mr-2" />Rimuovi
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4"><CardTitle className="text-sm font-semibold">Tecnici</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2 mb-4">
              {tecnici.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nessun tecnico aggiunto</p>
              ) : (
                tecnici.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 p-2.5 bg-secondary/50 rounded-md" data-testid={`row-tecnico-${t.id}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{t.nome}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {t.qualifica || "—"}{t.abilitazioneDm37 ? ` • DM37: ${t.abilitazioneDm37}` : ""}
                      </p>
                    </div>
                    {!t.attivo && <span className="text-xs text-muted-foreground">Inattivo</span>}
                    <button onClick={() => removeTecnico(t.id)} className="p-1 hover:bg-destructive/10 hover:text-destructive rounded transition-colors" data-testid={`button-remove-tecnico-${t.id}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="grid sm:grid-cols-3 gap-2 items-end">
              <div className="space-y-1"><Label className="text-xs">Nome *</Label><Input value={newTecnico.nome} onChange={e => setNewTecnico(t => ({ ...t, nome: e.target.value }))} placeholder="Nome tecnico" data-testid="input-new-tecnico" /></div>
              <div className="space-y-1"><Label className="text-xs">Qualifica</Label><Input value={newTecnico.qualifica} onChange={e => setNewTecnico(t => ({ ...t, qualifica: e.target.value }))} placeholder="Manutentore" /></div>
              <div className="flex gap-2">
                <Input value={newTecnico.abilitazioneDm37} onChange={e => setNewTecnico(t => ({ ...t, abilitazioneDm37: e.target.value }))} placeholder="DM37" />
                <Button variant="outline" onClick={addTecnico} disabled={!newTecnico.nome.trim()} data-testid="button-add-tecnico"><Plus className="w-4 h-4" /></Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end pt-2">
          <Button onClick={handleSave} disabled={saving} data-testid="button-save-impostazioni">
            <Save className="w-4 h-4 mr-2" />{saving ? "Salvataggio..." : "Salva impostazioni"}
          </Button>
        </div>
      </div>
    </div>
  );
}
