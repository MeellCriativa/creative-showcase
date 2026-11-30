/**
 * Rate limit do callback OAuth da Meta.
 *
 * A decisão definitiva é tomada por uma RPC atômica no banco (com lock
 * transacional e contagem persistente) para resistir a requisições
 * simultâneas e a reinícios da Edge Function. Este módulo concentra as
 * constantes, a leitura segura do IP e a lógica pura da janela, testável em
 * Node com dados controlados.
 */
import { sha256Hex } from "./payments/crypto.ts";

export const META_OAUTH_RATE_LIMIT = 5;
export const META_OAUTH_RATE_WINDOW_MS = 10 * 60 * 1000;

const IP_DOMAIN = "meta-oauth-ip-v1:";

export type RateLimitDecision = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
};

/**
 * Só confiamos no IP injetado pela Cloudflare. `X-Forwarded-For` vem de uma
 * chamada direta à Edge Function e pode ser forjado pelo cliente; usá-lo como
 * chave de limite permitiria ao atacante escolher o próprio bucket.
 */
export async function getMetaOAuthClientIpHash(headers: Headers): Promise<string | null> {
  const raw = headers.get("cf-connecting-ip")?.trim() || "";
  if (!raw || !/^[0-9a-fA-F:.]{7,45}$/.test(raw)) return null;
  return await sha256Hex(`${IP_DOMAIN}${raw}`);
}

/**
 * `attempts` são os instantes (epoch ms) já registrados para um mesmo escopo.
 * A janela é deslizante: tentativas antigas deixam de contar.
 */
export function evaluateMetaRateLimit(
  attempts: number[],
  options: {
    now: number;
    limit?: number;
    windowMs?: number;
  },
): RateLimitDecision {
  const limit = Math.max(1, Math.floor(options.limit ?? META_OAUTH_RATE_LIMIT));
  const windowMs = Math.max(1, Math.floor(options.windowMs ?? META_OAUTH_RATE_WINDOW_MS));
  const floor = options.now - windowMs;
  const active = attempts.filter((t) => Number.isFinite(t) && t > floor).sort((a, b) => a - b);

  if (active.length >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((active[0]! + windowMs - options.now) / 1000));
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, limit - active.length - 1),
  };
}
