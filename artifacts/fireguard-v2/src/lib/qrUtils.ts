import QRCode from "qrcode";

/** URL pubblico navigabile alla pagina di un presidio nel gestionale.
 *  Include il base path Vite (es. `/fireguard-v2/`) così che, scansionando il QR
 *  dal telefono, si arrivi esattamente alla pagina presidio. */
export function getPresidioPublicUrl(id: number | string): string {
  const base = import.meta.env.BASE_URL || "/";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}${base}presidi/${id}`;
}

/** URL pubblico navigabile alla pagina di un cliente. */
export function getClientePublicUrl(id: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}${base}clienti/${id}`;
}

export async function generateQrDataUrl(text: string, opts: {
  width?: number;
  margin?: number;
  errorCorrectionLevel?: "L" | "M" | "Q" | "H";
} = {}): Promise<string> {
  return QRCode.toDataURL(text, {
    width: opts.width ?? 320,
    margin: opts.margin ?? 1,
    // Livello H = ricostruisce fino al 30% di errori → resiste a graffi e sporco
    errorCorrectionLevel: opts.errorCorrectionLevel ?? "H",
    color: { dark: "#000000", light: "#ffffff" },
  });
}
