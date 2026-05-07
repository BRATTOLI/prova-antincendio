import { useEffect, useState } from "react";
import { useParams, useLocation, Link } from "wouter";
import { ChevronLeft, Building2, Phone, Mail, MapPin, User, Edit, Save, X, Plus, ClipboardList, Shield, Printer } from "lucide-react";
import { api, type Cliente, type Presidio, type SchedaConInterventi, tipoPresidioLabel, esitoLabel, esitoColorClass, tipoSchedaInfo } from "@/lib/api";
import { formatDateIT, scadenzaStatus, scadenzaLabel, scadenzaBadgeVariant } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { DymoLabelDialog } from "@/components/dymo/DymoLabelDialog";

export default function ClienteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [presidi, setPresidi] = useState<Presidio[]>([]);
  const [schede, setSchede] = useState<SchedaConInterventi[]>([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Cliente>>({});
  const [saving, setSaving] = useState(false);
  const [dymoPresidio, setDymoPresidio] = useState<Presidio | null>(null);

  useEffect(() => {
    api.clienti.get(id).then(c => { setCliente(c); setForm(c); }).catch(() => {});
    api.clienti.presidi(id).then(setPresidi).catch(() => {});
    api.clienti.schede(id).then(setSchede).catch(() => {});
  }, [id]);

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await api.clienti.update(id, form);
      setCliente(updated);
      setEditing(false);
      toast({ title: "Cliente aggiornato" });
    } catch (err) {
      toast({ title: (err as Error).message || "Errore durante il salvataggio", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  if (!cliente) {
    return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-6 bg-muted rounded w-48" /><div className="h-32 bg-muted rounded" /></div></div>;
  }

  const cpiStatus = scadenzaStatus(cliente.cpiScadenza);
  const contrattoStatus = scadenzaStatus(cliente.contrattoScadenza);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/clienti")} className="gap-1.5">
          <ChevronLeft className="w-4 h-4" />Clienti
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-medium text-sm truncate">{cliente.ragioneSociale}</span>
        <div className="ml-auto flex gap-2">
          {editing ? (
            <>
              <Button variant="outline" size="sm" onClick={() => { setEditing(false); setForm(cliente); }}><X className="w-3.5 h-3.5 mr-1.5" />Annulla</Button>
              <Button size="sm" onClick={handleSave} disabled={saving} data-testid="button-save-edit"><Save className="w-3.5 h-3.5 mr-1.5" />{saving ? "Salvo..." : "Salva"}</Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)} data-testid="button-edit-cliente"><Edit className="w-3.5 h-3.5 mr-1.5" />Modifica</Button>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-11 h-11 rounded-lg bg-secondary">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  {editing ? (
                    <Input value={form.ragioneSociale || ""} onChange={e => set("ragioneSociale", e.target.value)} className="font-semibold text-base h-8" />
                  ) : (
                    <h2 className="font-semibold text-base truncate">{cliente.ragioneSociale}</h2>
                  )}
                  <p className="text-xs text-muted-foreground font-mono">{cliente.id}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid sm:grid-cols-2 gap-4 text-sm">
              <InfoRow icon={MapPin} label="Indirizzo" editing={editing} value={form.indirizzo || ""} onChange={v => set("indirizzo", v)} display={`${cliente.indirizzo}${cliente.cap ? `, ${cliente.cap}` : ""} ${cliente.comune || cliente.paese}`.trim() || "—"} />
              {editing && (
                <>
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">CAP</p>
                    <Input value={form.cap || ""} onChange={e => set("cap", e.target.value)} className="h-7 text-sm" placeholder="00100" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Comune</p>
                    <Input value={form.comune || ""} onChange={e => set("comune", e.target.value)} className="h-7 text-sm" placeholder="Roma" />
                  </div>
                </>
              )}
              <InfoRow icon={User} label="Referente" editing={editing} value={form.referente || ""} onChange={v => set("referente", v)} display={cliente.referente || "—"} />
              <InfoRow icon={Phone} label="Telefono" editing={editing} value={form.telefono || ""} onChange={v => set("telefono", v)} display={cliente.telefono || "—"} />
              <InfoRow icon={Mail} label="Email" editing={editing} value={form.email || ""} onChange={v => set("email", v)} display={cliente.email || "—"} />
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">Tipo attività</p>
                {editing ? <Input value={form.tipo || ""} onChange={e => set("tipo", e.target.value)} className="h-7 text-sm" /> : <p>{cliente.tipo || "—"}</p>}
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">P.IVA</p>
                {editing ? <Input value={form.piva || ""} onChange={e => set("piva", e.target.value)} className="h-7 text-sm" /> : <p>{cliente.piva || "—"}</p>}
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">N° CPI</p>
                {editing ? <Input value={form.cpiNumero || ""} onChange={e => set("cpiNumero", e.target.value)} className="h-7 text-sm" /> : <p>{cliente.cpiNumero || "—"}</p>}
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">Scadenza CPI</p>
                {editing ? <Input type="date" value={form.cpiScadenza || ""} onChange={e => set("cpiScadenza", e.target.value)} className="h-7 text-sm" /> : (
                  <div className="flex items-center gap-2">
                    <span>{formatDateIT(cliente.cpiScadenza)}</span>
                    {cliente.cpiScadenza && <Badge variant={scadenzaBadgeVariant(cpiStatus)} className="text-xs">{scadenzaLabel(cpiStatus)}</Badge>}
                  </div>
                )}
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">N° Contratto</p>
                {editing ? <Input value={form.contrattoNumero || ""} onChange={e => set("contrattoNumero", e.target.value)} className="h-7 text-sm" /> : <p>{cliente.contrattoNumero || "—"}</p>}
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">Scadenza Contratto</p>
                {editing ? <Input type="date" value={form.contrattoScadenza || ""} onChange={e => set("contrattoScadenza", e.target.value)} className="h-7 text-sm" /> : (
                  <div className="flex items-center gap-2">
                    <span>{formatDateIT(cliente.contrattoScadenza)}</span>
                    {cliente.contrattoScadenza && <Badge variant={scadenzaBadgeVariant(contrattoStatus)} className="text-xs">{scadenzaLabel(contrattoStatus)}</Badge>}
                  </div>
                )}
              </div>
              {(cliente.note || editing) && (
                <div className="col-span-2">
                  <p className="text-xs text-muted-foreground mb-0.5">Note</p>
                  {editing ? <textarea className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" rows={2} value={form.note || ""} onChange={e => set("note", e.target.value)} /> : <p>{cliente.note || "—"}</p>}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2"><Shield className="w-4 h-4" />Presidi ({presidi.length})</CardTitle>
              <Link href={`/presidi?clienteId=${id}`}>
                <span className="text-xs text-muted-foreground hover:text-foreground cursor-pointer transition-colors">Vedi tutti</span>
              </Link>
            </CardHeader>
            <CardContent>
              {presidi.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">Nessun presidio associato</p> : (
                <div className="divide-y divide-border">
                  {presidi.slice(0, 8).map(p => {
                    const stato = scadenzaStatus(p.prossimaScadenza);
                    return (
                      <div key={p.id} className="flex items-center gap-2 py-2.5 hover:bg-accent/30 rounded px-1 transition-colors" data-testid={`row-presidio-${p.id}`}>
                        <Link href={`/presidi/${p.id}`} className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                          <Badge variant="outline" className="text-xs shrink-0 font-mono">{p.tipo}</Badge>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{p.codice} — {tipoPresidioLabel[p.tipo]}</p>
                            <p className="text-xs text-muted-foreground truncate">{p.ubicazione || "—"}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs text-muted-foreground">{formatDateIT(p.prossimaScadenza)}</p>
                            {p.prossimaScadenza && <Badge variant={scadenzaBadgeVariant(stato)} className="text-xs mt-0.5">{scadenzaLabel(stato)}</Badge>}
                          </div>
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 shrink-0"
                          title="Stampa Targhetta Dymo"
                          aria-label={`Stampa targhetta Dymo per presidio ${p.codice}`}
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDymoPresidio(p); }}
                          data-testid={`button-print-dymo-${p.id}`}
                        >
                          <Printer className="w-4 h-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2"><ClipboardList className="w-4 h-4" />Schede ({schede.length})</CardTitle>
              <Link href={`/schede/nuova?clienteId=${id}`}>
                <Button variant="outline" size="sm" className="h-7" data-testid="button-new-scheda">
                  <Plus className="w-3.5 h-3.5 mr-1" />Nuova
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {schede.length === 0 ? <p className="text-sm text-muted-foreground text-center py-4">Nessuna scheda registrata</p> : (
                <div className="space-y-3 max-h-[600px] overflow-y-auto">
                  {schede.map(({ scheda, interventi }) => {
                    const tipo = tipoSchedaInfo(interventi);
                    const ncCount = interventi.filter(i => i.esito === "nc").length;
                    const anomCount = interventi.filter(i => i.esito === "nd").length;
                    return (
                      <Link href={`/schede/${scheda.id}`} key={scheda.id}>
                        <div className="border border-border rounded-lg p-3 hover:bg-accent/30 transition-colors cursor-pointer" data-testid={`scheda-${scheda.id}`}>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="text-sm font-semibold leading-tight">
                              <span className="mr-1">{tipo.emoji}</span>
                              Scheda {tipo.label} &mdash; {formatDateIT(scheda.data)}
                            </p>
                            {ncCount > 0 ? (
                              <Badge variant="destructive" className="text-[10px] shrink-0">{ncCount} N.C.</Badge>
                            ) : anomCount > 0 ? (
                              <Badge variant="secondary" className="text-[10px] shrink-0 bg-amber-500/15 text-amber-700 border-amber-500/40">{anomCount} anomalie</Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px] shrink-0 bg-emerald-500/15 text-emerald-700 border-emerald-500/40">Tutti conformi</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">
                            {interventi.length} presidi
                            {scheda.operazione ? ` · ${scheda.operazione}` : ""}
                            {scheda.tecnico ? ` · ${scheda.tecnico}` : ""}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {interventi.slice(0, 6).map(i => (
                              <span key={i.id} className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] border ${esitoColorClass[i.esito] || esitoColorClass.nd}`}>
                                {i.presidioCodiceSnap || i.presidioTipoSnap}
                              </span>
                            ))}
                            {interventi.length > 6 && <span className="text-[10px] text-muted-foreground self-center">+{interventi.length - 6}</span>}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <DymoLabelDialog presidio={dymoPresidio} open={dymoPresidio !== null} onOpenChange={(v) => { if (!v) setDymoPresidio(null); }} />
    </div>
  );
}

function InfoRow({ icon: Icon, label, editing, value, onChange, display }: {
  icon: React.ElementType; label: string; editing: boolean; value: string; onChange: (v: string) => void; display: string;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-0.5 flex items-center gap-1"><Icon className="w-3 h-3" />{label}</p>
      {editing ? <Input value={value} onChange={e => onChange(e.target.value)} className="h-7 text-sm" /> : <p className="break-words">{display}</p>}
    </div>
  );
}
