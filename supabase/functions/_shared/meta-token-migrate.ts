/**
 * Recriptografia administrativa de tokens legados da Meta.
 *
 * Módulo puro (sem Deno, rede ou banco) para poder ser testado em Node com
 * dados controlados. Nunca devolve valores de token: apenas o estado de cada
 * identificador, para que o resultado possa ser registrado com segurança.
 *
 * Regras:
 * - somente tokens em texto puro são candidatos;
 * - tokens `v1:` já protegidos não são recriptografados nem reescritos;
 * - um token cifrado que não pode ser lido com a chave atual é marcado como
 *   falha (não é sobrescrito, para não destruir o único acesso existente);
 * - cada novo cifrado é verificado por descriptografia antes de ser aceito;
 * - o chamador aplica as mudanças em lotes, com `--commit` explícito.
 */
import { decryptMetaToken, encryptMetaToken } from "./meta-oauth.ts";

export type MetaTokenField = "facebook_access_token" | "refresh_token";

export type MetaTokenRow = {
  id: string;
  facebook_access_token: string | null;
  refresh_token: string | null;
};

export type TokenReencryptStatus = "encrypted" | "already_protected" | "skipped" | "failed";

/** Registro seguro: nunca contém o token, apenas o identificador e o motivo. */
export type TokenReencryptRecord = {
  id: string;
  field: MetaTokenField;
  status: TokenReencryptStatus;
  reason?: string;
};

export type TokenReencryptChange = {
  id: string;
  values: Partial<Record<MetaTokenField, string>>;
};

export type TokenReencryptPlan = {
  batches: TokenReencryptChange[][];
  records: TokenReencryptRecord[];
  summary: {
    scanned: number;
    encrypted: number;
    alreadyProtected: number;
    skipped: number;
    failed: number;
    changes: number;
  };
};

export function isLegacyMetaToken(value: string | null | undefined): boolean {
  return typeof value === "string" && value.length > 0 && !value.startsWith("v1:");
}

async function planField(
  row: MetaTokenRow,
  field: MetaTokenField,
): Promise<{ change: string | null; record: TokenReencryptRecord }> {
  const value = row[field];
  if (!value) {
    return {
      change: null,
      record: { id: row.id, field, status: "skipped", reason: "empty" },
    };
  }

  if (value.startsWith("v1:")) {
    const readable = await decryptMetaToken(value);
    return readable
      ? { change: null, record: { id: row.id, field, status: "already_protected" } }
      : {
          change: null,
          record: {
            id: row.id,
            field,
            status: "failed",
            reason: "undecryptable_with_current_key",
          },
        };
  }

  const encrypted = await encryptMetaToken(value);
  if (!encrypted) {
    return {
      change: null,
      record: {
        id: row.id,
        field,
        status: "failed",
        reason: "encryption_key_unavailable",
      },
    };
  }

  // Prova de recuperação: se não conseguimos ler de volta, não gravamos.
  if ((await decryptMetaToken(encrypted)) !== value) {
    return {
      change: null,
      record: { id: row.id, field, status: "failed", reason: "verification_failed" },
    };
  }

  return { change: encrypted, record: { id: row.id, field, status: "encrypted" } };
}

/**
 * Gera um plano idempotente: rodar novamente sobre o resultado não produz
 * novas mudanças. `batchSize` controla o tamanho de cada lote de escrita.
 */
export async function planMetaTokenReencryption(
  rows: MetaTokenRow[],
  options: { batchSize?: number } = {},
): Promise<TokenReencryptPlan> {
  const batchSize = Math.max(1, Math.floor(options.batchSize ?? 50));
  const records: TokenReencryptRecord[] = [];
  const changes: TokenReencryptChange[] = [];
  const byId = new Map<string, TokenReencryptChange>();

  for (const row of rows) {
    for (const field of ["facebook_access_token", "refresh_token"] as MetaTokenField[]) {
      const { change, record } = await planField(row, field);
      records.push(record);
      if (change) {
        let entry = byId.get(row.id);
        if (!entry) {
          entry = { id: row.id, values: {} };
          byId.set(row.id, entry);
          changes.push(entry);
        }
        entry.values[field] = change;
      }
    }
  }

  const batches: TokenReencryptChange[][] = [];
  for (let i = 0; i < changes.length; i += batchSize) {
    batches.push(changes.slice(i, i + batchSize));
  }

  const count = (status: TokenReencryptStatus) => records.filter((r) => r.status === status).length;

  return {
    batches,
    records,
    summary: {
      scanned: rows.length,
      encrypted: count("encrypted"),
      alreadyProtected: count("already_protected"),
      skipped: count("skipped"),
      failed: count("failed"),
      changes: changes.length,
    },
  };
}
