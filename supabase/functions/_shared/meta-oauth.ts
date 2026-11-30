/**
 * Segurança do OAuth e dos tokens da integração Meta (catálogo → WhatsApp).
 *
 * Módulo puro: usa apenas WebCrypto e variáveis de ambiente, sem Deno,
 * rede ou banco direto, para poder ser testado em Node. Segue o mesmo padrão
 * já aprovado no projeto para Melhor Envio e pagamentos:
 *
 * - `state` opaco, assinado, vinculado ao usuário/loja, com nonce e validade.
 * - nonce persistido e consumido uma única vez no banco (RPC atômica).
 * - tokens cifrados em repouso, com compatibilidade com tokens antigos.
 *
 * Nenhum segredo é devolvido ao frontend.
 */
import {
  decryptSecret,
  encryptSecret,
  readEnv,
  sha256Hex,
  signState,
  verifyState,
} from "./payments/crypto.ts";

export const META_STATE_TTL_MS = 10 * 60 * 1000;

const STATE_DOMAIN = "meta-oauth-state-v1:";
const TOKEN_DOMAIN = "meta-tokens-v1:";
const HASH_DOMAIN = "meta-oauth-state-hash-v1:";

export type MetaOAuthState = {
  catalogId: string;
  userId: string;
  nonce: string;
  expiresAt: number;
};

/**
 * Chave de assinatura dedicada ao OAuth da Meta, com separação de domínio.
 * Reaproveita segredos já presentes na plataforma sem criar novos secrets.
 */
async function stateKey(): Promise<string | null> {
  const base =
    readEnv("PAYMENT_STATE_SECRET") ||
    readEnv("PAYMENT_TOKEN_ENCRYPTION_KEY") ||
    readEnv("META_APP_SECRET") ||
    readEnv("APP_SECRET_META");
  return base ? sha256Hex(`${STATE_DOMAIN}${base}`) : null;
}

/** Chave AES dedicada aos tokens da Meta. */
async function tokenKey(): Promise<string | null> {
  const base =
    readEnv("PAYMENT_TOKEN_ENCRYPTION_KEY") ||
    readEnv("META_APP_SECRET") ||
    readEnv("APP_SECRET_META");
  return base ? sha256Hex(`${TOKEN_DOMAIN}${base}`) : null;
}

/**
 * Substitui o antigo `state = catalog_id`, que permitia CSRF e ligação da loja
 * da vítima a uma conta Meta do atacante.
 */
export async function createMetaOAuthState(
  input: { catalogId: string; userId: string },
  now: number = Date.now(),
): Promise<{ state: string; expiresAt: number } | null> {
  const key = await stateKey();
  if (!key) return null;
  const nonce = crypto.randomUUID().replace(/-/g, "") + (await sha256Hex(String(now))).slice(0, 8);
  const expiresAt = now + META_STATE_TTL_MS;
  const state = await signState(
    {
      v: 1,
      provider: "meta_catalog",
      c: input.catalogId,
      u: input.userId,
      n: nonce,
      exp: expiresAt,
    },
    key,
  );
  return state ? { state, expiresAt } : null;
}

/** Valida assinatura, expiração e formato. Nunca lança para o chamador. */
export async function readMetaOAuthState(
  state: string | null | undefined,
  now: number = Date.now(),
): Promise<MetaOAuthState | null> {
  const key = await stateKey();
  if (!key || !state) return null;
  const payload = await verifyState(state, key, now);
  if (!payload || payload["v"] !== 1 || payload["provider"] !== "meta_catalog") {
    return null;
  }

  const catalogId = payload["c"];
  const userId = payload["u"];
  const nonce = payload["n"];
  const expiresAt = Number(payload["exp"]);
  if (typeof catalogId !== "string" || !catalogId) return null;
  if (typeof userId !== "string" || !userId) return null;
  if (typeof nonce !== "string" || nonce.length < 16) return null;
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return null;

  return { catalogId, userId, nonce, expiresAt };
}

/** Hash persistido para garantir que o mesmo `state` só seja usado uma vez. */
export async function hashMetaOAuthState(state: string): Promise<string> {
  return sha256Hex(`${HASH_DOMAIN}${state}`);
}

/**
 * URL de retorno única para autorização e troca de código.
 * O padrão continua sendo a página `/painel/whatsapp` do worker de produção.
 */
export function getMetaRedirectUri(): string {
  const base = (readEnv("VITRINE_URL") || "https://vitrine.meellcriativa.workers.dev").replace(
    /\/+$/,
    "",
  );
  return `${base}/painel/whatsapp`;
}

export function getMetaCredentials(): { appId: string; appSecret: string } | null {
  const appId = readEnv("META_APP_ID") || readEnv("APP_ID_META") || "";
  const appSecret = readEnv("META_APP_SECRET") || readEnv("APP_SECRET_META") || "";
  return appId && appSecret ? { appId, appSecret } : null;
}

/** Número do WhatsApp no formato E.164 exigido pelo fluxo da Meta. */
export function isValidMetaPhoneNumber(value: string | null | undefined): boolean {
  return typeof value === "string" && /^\+\d{12,15}$/.test(value);
}

/** Grava tokens cifrados em repouso. Aceita o formato antigo sem alterá-lo. */
export async function encryptMetaToken(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  if (value.startsWith("v1:")) return value;
  const key = await tokenKey();
  if (!key) return null;
  return encryptSecret(value, key);
}

/**
 * Lê tokens cifrados ou em texto puro. O fallback é necessário para não
 * interromper lojas conectadas antes desta correção.
 */
export async function decryptMetaToken(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  if (!value.startsWith("v1:")) return value;
  const key = await tokenKey();
  if (!key) return null;
  return decryptSecret(value, key);
}

/** Erros do PostgREST que significam "recurso opcional ainda não existe". */
export function isMissingMetaSchema(error: unknown): boolean {
  const code =
    (error as { code?: string } | null)?.code ||
    (error as { details?: string } | null)?.details ||
    "";
  return code === "42P01" || code === "42883" || code === "42501" || code === "PGRST202";
}

export function isMetaUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "23505";
}
