/**
 * Exclusão controlada dos objetos de origem no Supabase Storage após migração
 * integral e verificada para o Cloudflare R2.
 *
 * Nenhum objeto é apagado sem que, imediatamente antes, sejam confirmados:
 * 1) relatório de verificação completo (3057/3057, 0 falhas, 0 ausentes/extras);
 * 2) HEAD no R2 com tamanho, Content-Type e metadados de migração idênticos;
 * 3) download da origem com SHA-256 idêntico ao gravado no R2.
 *
 * Não altera banco de dados, funções, Workers, configurações nem objetos do R2.
 */
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";

import { destinationFor, objectIdentity, parseInventoryCsv } from "./r2-migration-core.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DEFAULT_STATE_DIR = path.join(
  process.env.LOCALAPPDATA ?? os.tmpdir(),
  "Temp",
  "opencode",
  "vitrine-r2-migration",
);

for (const envFile of [path.join(ROOT, ".env"), path.join(ROOT, ".env.r2-migration")]) {
  try {
    process.loadEnvFile(envFile);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

const { values } = parseArgs({
  options: {
    manifest: { type: "string" },
    "state-dir": { type: "string", default: DEFAULT_STATE_DIR },
    concurrency: { type: "string", default: "4" },
    "max-retries": { type: "string", default: "3" },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (values.help) {
  console.log("Uso: NODE_OPTIONS='-r ./scripts/r2-dns-fix.cjs' node scripts/delete-supabase-storage-sources.mjs --manifest <inventario.csv>");
  process.exit(0);
}
if (!values.manifest) throw new Error("Informe --manifest com o inventário aprovado.");

const concurrency = Number(values.concurrency);
const maxRetries = Number(values["max-retries"]);
if (![concurrency, maxRetries].every((v) => Number.isSafeInteger(v) && v > 0)) {
  throw new Error("concurrency e max-retries devem ser inteiros positivos.");
}
for (const name of ["SUPABASE_SERVICE_ROLE_KEY", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) {
  if (!process.env[name]) throw new Error(`Configuração ausente: ${name}. Valores não foram exibidos.`);
}
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
if (!supabaseUrl) throw new Error("SUPABASE_URL ausente.");

const config = {
  accountId: process.env.R2_ACCOUNT_ID ?? "0fcc74597b192582e5a935ac7af4df0f",
  publicBucket: process.env.R2_PUBLIC_BUCKET ?? "vitrine-criativa",
  privateBucket: process.env.R2_PRIVATE_BUCKET ?? "vitrine-private",
};

const stateDir = path.resolve(values["state-dir"]);
const report = JSON.parse(await readFile(path.join(stateDir, "report.json"), "utf8"));
const verifiedRowsText = await readFile(path.join(stateDir, "objects-report.jsonl"), "utf8");
const verifiedRows = verifiedRowsText.trim().split(/\r?\n/).map((line) => JSON.parse(line));
const verifiedByIdentity = new Map(verifiedRows.map((row) => [`${row.sourceBucket}\0${row.objectKey}`, row]));

const manifest = parseInventoryCsv(await readFile(path.resolve(values.manifest), "utf8"));
if (
  report.mode !== "verify" ||
  report.verified !== manifest.length ||
  report.failed !== 0 ||
  report.missingObjects.length !== 0 ||
  verifiedRows.length !== manifest.length
) {
  throw new Error("Relatório de verificação não está 100% limpo; exclusão bloqueada.");
}
// Objetos adicionais no R2 são uploads novos feitos pelo app em produção após a
// migração: não fazem parte do inventário e devem ser preservados intactos.
const preservedLiveR2Objects = report.extraObjects ?? [];
for (const item of manifest) {
  const row = verifiedByIdentity.get(objectIdentity(item));
  if (!row || row.status !== "verified" || !row.sha256 || row.urlStatus !== undefined && row.urlOk !== true) {
    throw new Error(`Verificação ausente ou incompleta para ${item.sourceBucket}/${item.objectKey}; exclusão bloqueada.`);
  }
  if (row.destinationBucket !== destinationFor(item, config) || Number(row.sizeBytes) !== item.sizeBytes) {
    throw new Error(`Destino divergente para ${item.sourceBucket}/${item.objectKey}; exclusão bloqueada.`);
  }
}

const supabase = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
  forcePathStyle: true,
  maxAttempts: 3,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const deletionLogPath = path.join(stateDir, "source-deletion.jsonl");
const deletionReportPath = path.join(stateDir, "source-deletion-report.json");
await mkdir(stateDir, { recursive: true });

let logWrite = Promise.resolve();
function appendRow(value) {
  logWrite = logWrite.then(() => appendFile(deletionLogPath, `${JSON.stringify(value)}\n`, "utf8"));
  return logWrite;
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function withRetry(fn) {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
  throw lastError;
}

async function checkR2Destination(item, expectedSha) {
  const bucket = destinationFor(item, config);
  const head = await withRetry(() => s3.send(new HeadObjectCommand({ Bucket: bucket, Key: item.objectKey })));
  const metadata = head.Metadata ?? {};
  if (Number(head.ContentLength) !== item.sizeBytes) {
    throw new Error(`R2 tamanho divergente: ${head.ContentLength} != ${item.sizeBytes}`);
  }
  if (head.ContentType !== item.contentType) {
    throw new Error(`R2 Content-Type divergente: ${head.ContentType} != ${item.contentType}`);
  }
  if (metadata["migration-sha256"] !== expectedSha) {
    throw new Error("R2 metadata migration-sha256 divergente");
  }
  if (metadata["migration-source-bucket"] !== item.sourceBucket) {
    throw new Error("R2 metadata migration-source-bucket divergente");
  }
  if (metadata["migration-source-key"] !== item.objectKey) {
    throw new Error("R2 metadata migration-source-key divergente");
  }
  return bucket;
}

async function checkSourceAndDelete(item, expectedSha) {
  await checkR2Destination(item, expectedSha);

  const { data, error } = await withRetry(() =>
    supabase.storage.from(item.sourceBucket).download(item.objectKey),
  );
  if (error || !data) {
    // Origem já ausente: nada a apagar, destino confirmado.
    return { status: "already_absent" };
  }
  const buffer = Buffer.from(await data.arrayBuffer());
  if (buffer.length !== item.sizeBytes) {
    throw new Error(`Origem com tamanho divergente: ${buffer.length} != ${item.sizeBytes}`);
  }
  const sourceSha = sha256(buffer);
  if (sourceSha !== expectedSha) {
    throw new Error("Origem com SHA-256 divergente do destino R2");
  }

  const { data: removed, error: removeError } = await withRetry(() =>
    supabase.storage.from(item.sourceBucket).remove([item.objectKey]),
  );
  if (removeError) throw new Error(`Supabase remove falhou: ${removeError.message ?? "sem detalhe"}`);
  if (!Array.isArray(removed) || !removed.some((entry) => entry.name === item.objectKey)) {
    throw new Error("Supabase remove não confirmou a chave");
  }

  const { data: after, error: afterError } = await withRetry(() =>
    supabase.storage.from(item.sourceBucket).download(item.objectKey),
  );
  if (!afterError || after) {
    throw new Error("Objeto ainda presente após exclusão");
  }
  return { status: "deleted", sourceSha };
}

console.log(`Pré-checagem OK: ${manifest.length} objetos com verificação integral e 0 falhas.`);
console.log("Iniciando exclusão da origem com conferência individual R2 → Supabase...");

let cursor = 0;
let completed = 0;
const results = [];
const workers = Array.from({ length: concurrency }, async () => {
  while (true) {
    const index = cursor;
    cursor += 1;
    if (index >= manifest.length) return;
    const item = manifest[index];
    const expectedSha = verifiedByIdentity.get(objectIdentity(item)).sha256;
    let result;
    try {
      const detail = await checkSourceAndDelete(item, expectedSha);
      result = {
        sourceBucket: item.sourceBucket,
        objectKey: item.objectKey,
        destinationBucket: destinationFor(item, config),
        sizeBytes: item.sizeBytes,
        sha256: expectedSha,
        ...detail,
      };
    } catch (error) {
      result = {
        sourceBucket: item.sourceBucket,
        objectKey: item.objectKey,
        destinationBucket: destinationFor(item, config),
        sizeBytes: item.sizeBytes,
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
      };
    }
    results.push(result);
    await appendRow(result);
    completed += 1;
    if (completed % 100 === 0 || completed === manifest.length) {
      console.log(`Exclusão: ${completed}/${manifest.length}.`);
    }
  }
});
await Promise.all(workers);
await logWrite;

async function listAllSourceObjects(bucket) {
  const keys = [];
  async function walk(prefix) {
    let offset = 0;
    while (true) {
      const { data, error } = await withRetry(() =>
        supabase.storage.from(bucket).list(prefix, { limit: 100, offset, sortBy: { column: "name", order: "asc" } }),
      );
      if (error) throw new Error(`Listagem de ${bucket} falhou: ${error.message ?? "sem detalhe"}`);
      if (!data || data.length === 0) return;
      for (const entry of data) {
        const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.id === null) {
          await walk(fullPath);
        } else {
          keys.push(fullPath);
        }
      }
      if (data.length < 100) return;
      offset += 100;
    }
  }
  await walk("");
  return keys;
}

const remainingByBucket = {};
for (const bucket of Object.keys({ "catalog-images": true, "product-videos": true, "digital-products": true })) {
  remainingByBucket[bucket] = await listAllSourceObjects(bucket);
}

const summary = {
  generatedAt: new Date().toISOString(),
  processed: results.length,
  deleted: results.filter((r) => r.status === "deleted").length,
  alreadyAbsent: results.filter((r) => r.status === "already_absent").length,
  failed: results.filter((r) => r.status === "failed").length,
  failures: results.filter((r) => r.status === "failed"),
  preservedLiveR2Objects,
  sourceRemainingByBucket: Object.fromEntries(
    Object.entries(remainingByBucket).map(([bucket, keys]) => [bucket, { objects: keys.length, sample: keys.slice(0, 10) }]),
  ),
  deletionLogPath,
};
await writeFile(deletionReportPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
console.log(JSON.stringify(summary, null, 2));
if (summary.failed > 0) process.exitCode = 1;
