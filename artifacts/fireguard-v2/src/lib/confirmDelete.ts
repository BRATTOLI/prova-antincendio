/**
 * Doppia conferma obbligatoria per qualsiasi cancellazione (clienti, presidi,
 * schede, ricambi, foto, preventivi, tecnici, ecc.).
 *
 * Prima conferma: avviso con il testo specifico dell'azione.
 * Seconda conferma: avviso "ULTIMA CONFERMA" che spiega l'irreversibilita'.
 *
 * Restituisce true SOLO se l'utente ha confermato entrambe le volte.
 *
 * Uso:
 *   if (!confirmDelete(`Eliminare il cliente "${nome}"?`)) return;
 *   await api.clienti.delete(id);
 */
export function confirmDelete(message: string, opts?: { secondMessage?: string }): boolean {
  if (typeof window === "undefined") return false;
  const first = window.confirm(`${message}\n\nQuesta azione non puo' essere annullata.`);
  if (!first) return false;
  const second = opts?.secondMessage
    ?? "ULTIMA CONFERMA\n\nProcedere definitivamente con l'eliminazione?";
  return window.confirm(second);
}
