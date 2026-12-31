/**
 * Constantes e helpers puros de URL do bucket público do Cloudflare R2.
 * Sem dependência de Supabase para poder ser usado em SSR, testes e módulos
 * de renderização de imagem.
 */

export const R2_PUBLIC_BASE_URL =
  (import.meta.env?.["VITE_R2_PUBLIC_BASE_URL"] as string | undefined)?.replace(/\/+$/, "") ??
  "https://pub-45940adc6219422191ad94af234c59de.r2.dev";

export const R2_HOST = (() => {
  try {
    return new URL(R2_PUBLIC_BASE_URL).host;
  } catch {
    return "pub-45940adc6219422191ad94af234c59de.r2.dev";
  }
})();

/** Codificação RFC 3986 por segmento, idêntica à assinatura SigV4 do R2. */
export function encodeR2Key(key: string): string {
  return key
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
    )
    .join("/");
}

export function r2PublicUrl(key: string): string {
  return `${R2_PUBLIC_BASE_URL}/${encodeR2Key(key.replace(/^\/+/, ""))}`;
}

/** Extrai a chave R2 de uma URL pública ou de transformação `/cdn-cgi/image/...`. */
export function r2KeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.pathname.startsWith("/cdn-cgi/image/")) {
      const marker = parsed.pathname.indexOf("/https://");
      if (marker < 0) return null;
      const source = new URL(parsed.pathname.slice(marker + 1));
      if (source.host !== R2_HOST) return null;
      return decodeSourcePath(source.pathname.slice(1));
    }
    if (parsed.host !== R2_HOST) return null;
    return decodeSourcePath(parsed.pathname.slice(1));
  } catch {
    return null;
  }
}

function decodeSourcePath(path: string): string | null {
  const segments = path.split("/").map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  });
  if (
    segments.some(
      (segment) =>
        !segment ||
        segment === "." ||
        segment === ".." ||
        segment.includes("/") ||
        segment.includes("\\") ||
        Array.from(segment).some((char) => char.charCodeAt(0) < 32),
    )
  ) {
    return null;
  }
  return segments.join("/");
}
