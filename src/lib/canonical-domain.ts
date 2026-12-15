import { SITE_URL } from "./site.ts";

const LEGACY_HOST = "vitrine.meellcriativa.workers.dev";
const PUBLIC_PATHS = ["/", "/privacidade", "/termos", "/exclusao-de-dados"];

/** Redireciona links públicos antigos; mantém login e painel no host antigo. */
export function canonicalPublicRedirect(requestUrl: string, method: string): string | null {
  if (method !== "GET" && method !== "HEAD") return null;

  const request = new URL(requestUrl);
  if (request.hostname.toLowerCase() !== LEGACY_HOST) return null;

  const isPublicPath =
    PUBLIC_PATHS.includes(request.pathname) ||
    request.pathname === "/c" ||
    request.pathname.startsWith("/c/") ||
    request.pathname === "/s" ||
    request.pathname.startsWith("/s/");

  if (!isPublicPath) return null;

  const destination = new URL(SITE_URL);
  destination.pathname = request.pathname;
  destination.search = request.search;
  return destination.toString();
}
