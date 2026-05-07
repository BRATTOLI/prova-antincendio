/**
 * Comprime un File immagine in JPEG base64 (data URL),
 * ridimensionando il lato lungo a `maxSide` e applicando `quality`.
 * Restituisce la stringa data:image/jpeg;base64,...
 */
export async function compressImageToBase64(
  file: File,
  maxSide = 1280,
  quality = 0.7,
): Promise<string> {
  const dataUrl = await readAsDataURL(file);
  const img = await loadImage(dataUrl);

  const { width, height } = img;
  const ratio = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.round(width * ratio);
  const h = Math.round(height * ratio);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context non disponibile");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Lettura file fallita"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Caricamento immagine fallito"));
    img.src = src;
  });
}
