/**
 * Persistência da preferência de idioma.
 *
 * Duas camadas, ambas sem login:
 *   - cookie `vitrine_locale` (fonte usada pelo SSR e, por isso, preferida);
 *   - `localStorage` (fallback quando o cookie não está disponível).
 *
 * `persistLocale()` sempre grava nas duas camadas. Se elas divergirem (cookie
 * limpo, bloqueado ou alterado fora da aplicação), o cookie prevalece para que
 * o efeito de hidratação não troque o idioma já renderizado no HTML pelo SSR.
 *
 * NUNCA lê a preferência do sistema/navegador: o primeiro acesso é sempre
 * português e a escolha manual do usuário nunca é sobrescrita por detecção
 * automática.
 */
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  type Locale,
} from "./config.ts";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * Lê apenas o cookie de idioma.
 *
 * É o valor disponível tanto no servidor (SSR) quanto no cliente, então os dois
 * renderizam o mesmo idioma — sem "flash" de português e sem erro de hidratação.
 */
export function readLocaleCookie(): Locale | null {
  try {
    if (typeof document === "undefined" || !document.cookie) return null;
    const match = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${LOCALE_COOKIE}=`));
    if (!match) return null;
    return normalizeLocale(decodeURIComponent(match.slice(LOCALE_COOKIE.length + 1)));
  } catch {
    return null;
  }
}

/**
 * Lê a preferência salva.
 *
 * O cookie vem primeiro porque é a mesma fonte usada pelo SSR: assim o efeito
 * que roda após a hidratação confirma o idioma já presente no HTML em vez de
 * trocá-lo por um `localStorage` dessincronizado (evita "flash" de idioma).
 * O `localStorage` continua como fallback se o cookie não existir ou for inválido.
 */
export function readStoredLocale(): Locale | null {
  const fromCookie = readLocaleCookie();
  if (fromCookie) return fromCookie;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return normalizeLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
    }
  } catch {
    // localStorage bloqueado (modo privado/iframe): sem preferência adicional.
  }
  return null;
}

/** Salva a preferência (localStorage + cookie). */
export function persistLocale(locale: Locale): void {
  const safe: Locale = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, safe);
    }
  } catch {
    // Sem localStorage seguimos com o cookie.
  }
  try {
    if (typeof document !== "undefined") {
      document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(safe)}; path=/; max-age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
    }
  } catch {
    // Sem cookie o idioma continua válido durante a sessão atual.
  }
}

/** Aplica o idioma ao documento (`<html lang>`), mantendo acessibilidade/SEO. */
export function applyDocumentLocale(locale: Locale, intl: string): void {
  try {
    if (typeof document === "undefined") return;
    document.documentElement.lang = intl;
    document.documentElement.dir = "ltr";
  } catch {
    // SSR/ambiente sem DOM.
  }
}
