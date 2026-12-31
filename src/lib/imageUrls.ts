/**
 * Otimização global de imagens sem reprocessar ou duplicar arquivos.
 *
 * As imagens novas são gravadas no bucket público do Cloudflare R2
 * (`vitrine-criativa`), servido por `pub-...r2.dev`. As URLs antigas do
 * Supabase Storage (`catalog-images`, assinadas ou de render) continuam
 * reconhecidas e são convertidas em tempo de leitura para as URLs do R2,
 * sem tocar no banco nem exigir migração imediata de dados.
 *
 * O redimensionamento usa o `/cdn-cgi/image/` do Cloudflare Images no domínio
 * `vitrinecriativa.link`, com a origem R2 na allowlist do Worker. Isso também
 * converte HEIC/HEIF para WebP, mantendo compatibilidade com todos os navegadores.
 *
 * Se a URL não for imagem de catálogo (pix QR, arquivo digital, data URL ou
 * link externo), devolvemos a original intacta.
 */

import { R2_HOST, R2_PUBLIC_BASE_URL, r2KeyFromUrl, r2PublicUrl } from "./r2Urls.ts";

const SUPABASE_OBJECT_PATH = /^\/storage\/v1\/object\/(?:sign|public)\/catalog-images\/(.+)$/;
const SUPABASE_RENDER_PATH =
  /^\/storage\/v1\/render\/image\/(?:public|authenticated)\/catalog-images\/(.+)$/;
const TRANSFORM_PREFIX = "/cdn-cgi/image/";

/** Domínio que serve as transformações `/cdn-cgi/image/` (Worker vitrine). */
export const IMAGE_TRANSFORM_ORIGIN =
  (import.meta.env?.["VITE_APP_URL"] as string | undefined)?.replace(/\/+$/, "") ??
  "https://vitrinecriativa.link";

/** Larguras usadas nas vitrines (em pixels). */
export const IMAGE_WIDTHS = {
  thumb: 400,
  card: 800,
  detail: 1200,
} as const;

/** Qualidade padrão: boa relação tamanho/qualidade para fotos de produto. */
export const IMAGE_QUALITY = 82;
const MIN_WIDTH = 16;
const MAX_WIDTH = 2400;

function clamp(value: number, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Retorna a chave do objeto de imagem de catálogo (R2 ou legado Supabase),
 * ou null quando a URL não é uma imagem desse conjunto.
 */
function catalogImagePath(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) return null;
    if (parsed.pathname.startsWith(TRANSFORM_PREFIX)) return null; // já otimizada

    if (parsed.host === R2_HOST) {
      return r2KeyFromUrl(url);
    }

    const match =
      SUPABASE_OBJECT_PATH.exec(parsed.pathname) ?? SUPABASE_RENDER_PATH.exec(parsed.pathname);
    if (!match?.[1]) return null;

    const segments = match[1].split("/").map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
    if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;
    return segments.map(encodeURIComponent).join("/");
  } catch {
    return null;
  }
}

/**
 * URL pública e estável do objeto no R2, sem token de assinatura e sem expiração.
 *
 * Crawlers de WhatsApp, Instagram, Facebook e X precisam buscar a imagem sem
 * credenciais. URLs legadas assinadas do Supabase são mapeadas para a mesma
 * chave no R2; URLs de outros domínios permanecem intactas.
 */
export function publicImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const path = catalogImagePath(url);
  if (!path) return url;
  return r2PublicUrl(path);
}

/** Constrói a URL de transformação WebP para uma largura específica. */
export function optimizedImageUrl(
  url: string | null | undefined,
  width: number = IMAGE_WIDTHS.detail,
  quality: number = IMAGE_QUALITY,
): string | null {
  if (!url) return null;
  const path = catalogImagePath(url);
  if (!path) return null;
  const w = clamp(width, MIN_WIDTH, MAX_WIDTH, IMAGE_WIDTHS.detail);
  const q = clamp(quality, 1, 100, IMAGE_QUALITY);
  // `fit=contain` mantém a proporção do original (o antigo `resize=contain` do
  // Supabase render); `format=webp` converte também imagens HEIC/HEIF.
  return `${IMAGE_TRANSFORM_ORIGIN}/cdn-cgi/image/width=${w},fit=contain,format=webp,quality=${q}/${R2_PUBLIC_BASE_URL}/${path}`;
}

/** `srcSet` com várias larguras para o navegador escolher conforme o dispositivo. */
export function optimizedImageSrcSet(
  url: string | null | undefined,
  widths: readonly number[] = [IMAGE_WIDTHS.thumb, IMAGE_WIDTHS.card, IMAGE_WIDTHS.detail],
  quality: number = IMAGE_QUALITY,
): string | null {
  if (!url) return null;
  const entries = widths
    .map((width) => {
      const optimized = optimizedImageUrl(url, width, quality);
      return optimized ? `${optimized} ${width}w` : null;
    })
    .filter((entry): entry is string => Boolean(entry));
  return entries.length ? entries.join(", ") : null;
}

/**
 * Handler de `onError`: se a versão otimizada falhar, voltamos à URL pública
 * original do R2 (e, como último recurso, à URL salva no banco).
 */
export function imageFallback(original: string | null | undefined) {
  return (event: {
    currentTarget: { src: string; dataset: Record<string, string | undefined> };
  }) => {
    if (!original) return;
    const element = event.currentTarget;
    const level = Number(element.dataset["imageFallbackApplied"] ?? "0");
    if (level >= 2) return;
    element.dataset["imageFallbackApplied"] = String(level + 1);
    element.src = level === 0 ? (publicImageUrl(original) ?? original) : original;
  };
}
