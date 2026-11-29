/**
 * Download de imagens da loja sem depender da miniatura otimizada: a URL original
 * é buscada em tamanho completo e salva com um nome de arquivo seguro.
 */

export function imageFileNameFromUrl(url: string, fallback = "imagem"): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    const lastSegment = segments.pop();
    const last = lastSegment ? decodeURIComponent(lastSegment) : "";
    const safe = last.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_");
    if (!safe) return `${fallback}.jpg`;
    return /\.[a-zA-Z0-9]{2,5}$/.test(safe) ? safe : `${safe}.jpg`;
  } catch {
    return `${fallback}.jpg`;
  }
}

/** Baixa a imagem original (sem os parâmetros de render usados nas miniaturas). */
export async function downloadImage(url: string, fallbackName = "imagem"): Promise<void> {
  const response = await fetch(url, { mode: "cors", credentials: "omit" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = imageFileNameFromUrl(url, fallbackName);
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
  }
}
