import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";

import { destinationFor, objectIdentity, parseInventoryCsv, publicObjectUrl, summarizeManifest } from "./r2-migration-core.mjs";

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
  allowPositionals: true,
  options: {
    manifest: { type: "string" },
    "state-dir": { type: "string", default: DEFAULT_STATE_DIR },
    transfer: { type: "boolean", default: false },
    verify: { type: "boolean", default: false },
    "check-public-urls": { type: "boolean", default: false },
    concurrency: { type: "string", default: "4" },
    "batch-size": { type: "string", default: "50" },
    "max-retries": { type: "string", default: "3" },
    help: { type: "boolean", short: "h", default: false },
  },
});

function printHelp() {
  console.log(`Uso:
  node scripts/migrate-storage-to-r2.mjs --manifest <inventario.csv>
  node scripts/migrate-storage-to-r2.mjs --manifest <inventario.csv> --transfer
  node scripts/migrate-storage-to-r2.mjs --manifest <inventario.csv> --verify --check-public-urls

Sem --transfer ou --verify, o script apenas valida o manifesto e mostra o plano.
Não existe comando para apagar objetos da origem.`);
}

if (values.help) {
  printHelp();
  process.exit(0);
}

const manifestPath = values.manifest;
if (!manifestPath) {
  printHelp();
  throw new Error("Informe --manifest com o CSV do inventário aprovado.");
}
if (values.transfer && values.verify) {
  throw new Error("Use --transfer ou --verify em cada execução, não ambos.");
}
if (values["check-public-urls"] && !values.verify) {
  throw new Error("--check-public-urls exige --verify.");
}

const concurrency = Number(values.concurrency);
const batchSize = Number(values["batch-size"]);
const maxRetries = Number(values["max-retries"]);
if (![concurrency, batchSize, maxRetries].every((value) => Number.isSafeInteger(value) && value > 0)) {
  throw new Error("Concurrency, batch-size e max-retries precisam ser inteiros positivos.");
}

const manifestText = await readFile(path.resolve(manifestPath), "utf8");
const manifest = parseInventoryCsv(manifestText);
const config = {
  accountId: process.env.R2_ACCOUNT_ID ?? "0fcc74597b192582e5a935ac7af4df0f",
  publicBucket: process.env.R2_PUBLIC_BUCKET ?? "vitrine-criativa",
  privateBucket: process.env.R2_PRIVATE_BUCKET ?? "vitrine-private",
  publicBaseUrl:
    process.env.R2_PUBLIC_BASE_URL ??
    "https://pub-45940adc6219422191ad94af234c59de.r2.dev",
};
const summary = summarizeManifest(manifest, config);

console.log("Plano Supabase → R2 (nenhum upload nesta etapa):");
console.log(JSON.stringify(summary, null, 2));
console.log(`Inventário validado: ${manifest.length} objetos; sem chaves duplicadas.`);
if (!values.transfer && !values.verify) process.exit(0);

const required = values.transfer || values.verify
  ? ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_URL ou VITE_SUPABASE_URL", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]
  : [];
const missing = required.filter((name) => {
  if (name === "SUPABASE_URL ou VITE_SUPABASE_URL") {
    return !(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
  }
  return !process.env[name];
});
if (missing.length) {
  throw new Error(`Credenciais/configuração ausentes: ${missing.join(", ")}. Valores não foram exibidos.`);
}

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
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

const stateDir = path.resolve(values["state-dir"]);
await mkdir(stateDir, { recursive: true });
const checkpointPath = path.join(stateDir, "checkpoint.jsonl");
const errorsPath = path.join(stateDir, "errors.jsonl");
const reportPath = path.join(stateDir, "report.json");
const rowsPath = path.join(stateDir, "objects-report.jsonl");

let logWrite = Promise.resolve();
function appendJsonl(filePath, value) {
  const line = `${JSON.stringify(value)}\n`;
  logWrite = logWrite.then(() => appendFile(filePath, line, "utf8"));
  return logWrite;
}

async function readCheckpoint() {
  let content;
  try {
    content = await readFile(checkpointPath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return new Map();
    throw error;
  }
  const latest = new Map();
  for (const line of content.split(/\r?\n/)) {
    if (!line) continue;
    try {
      const entry = JSON.parse(line);
      latest.set(`${entry.sourceBucket}\0${entry.objectKey}`, entry);
    } catch {
      // A torn final line from an interrupted append is ignored; earlier entries remain usable.
    }
  }
  return latest;
}

function targetBucket(item) {
  return destinationFor(item, config);
}

function isMissingObject(error) {
  return (
    error?.$metadata?.httpStatusCode === 404 ||
    error?.name === "NotFound" ||
    error?.name === "NoSuchKey"
  );
}

async function headObject(bucket, key) {
  try {
    return await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  } catch (error) {
    if (isMissingObject(error)) return null;
    throw error;
  }
}

async function bodyToBuffer(body) {
  if (!body) return Buffer.alloc(0);
  if (typeof body.transformToByteArray === "function") {
    return Buffer.from(await body.transformToByteArray());
  }
  const chunks = [];
  for await (const chunk of body) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function sourceBuffer(item) {
  const { data, error } = await supabase.storage.from(item.sourceBucket).download(item.objectKey);
  if (error) throw new Error(`Supabase download falhou (${error.statusCode ?? "sem status"}).`);
  if (!data) throw new Error("Supabase retornou objeto vazio sem erro.");
  const buffer = Buffer.from(await data.arrayBuffer());
  if (buffer.length !== item.sizeBytes) {
    throw new Error(`Tamanho de origem divergente: manifesto=${item.sizeBytes}, download=${buffer.length}.`);
  }
  return buffer;
}

async function targetBuffer(bucket, key) {
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return bodyToBuffer(result.Body);
}

function metadataMatches(head, item, hash) {
  const metadata = head?.Metadata ?? {};
  return (
    Number(head?.ContentLength) === item.sizeBytes &&
    head?.ContentType === item.contentType &&
    metadata["migration-source-bucket"] === item.sourceBucket &&
    metadata["migration-source-key"] === item.objectKey &&
    metadata["migration-sha256"] === hash
  );
}

function redactError(error) {
  let message = error instanceof Error ? error.message : "Erro desconhecido";
  for (const secret of [process.env.R2_SECRET_ACCESS_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY]) {
    if (secret) message = message.split(secret).join("[REDACTED]");
  }
  return `${error?.name ?? "Error"}: ${message.slice(0, 500)}`;
}

async function verifyTarget(item, bucket, source) {
  const head = await headObject(bucket, item.objectKey);
  if (!head) throw new Error("Objeto não existe no destino.");
  if (Number(head.ContentLength) !== item.sizeBytes) throw new Error("Content-Length diferente da origem.");
  if (head.ContentType !== item.contentType) throw new Error("Content-Type diferente da origem.");
  const target = await targetBuffer(bucket, item.objectKey);
  if (target.length !== source.length) throw new Error("Tamanho do corpo R2 diferente da origem.");
  const sourceHash = sha256(source);
  const targetHash = sha256(target);
  if (sourceHash !== targetHash) throw new Error("SHA-256 da origem e do R2 não coincide.");
  return { head, sha256: sourceHash };
}

async function copyOne(item, checkpoints) {
  const bucket = targetBucket(item);
  const identity = objectIdentity(item);
  const previous = checkpoints.get(identity);
  const head = await headObject(bucket, item.objectKey);

  if (previous?.status === "verified" && head && metadataMatches(head, item, previous.sha256)) {
    return { ...previous, status: "verified", skipped: true };
  }

  const source = await sourceBuffer(item);
  const sourceHash = sha256(source);
  if (head) {
    const destination = await targetBuffer(bucket, item.objectKey);
    if (destination.length !== source.length || sha256(destination) !== sourceHash) {
      throw new Error("Conflito: a chave já existe no destino com conteúdo diferente; não foi sobrescrita.");
    }
    if (head.ContentType !== item.contentType) {
      throw new Error("Conflito: a chave já existe com Content-Type diferente; não foi sobrescrita.");
    }
    return {
      sourceBucket: item.sourceBucket,
      objectKey: item.objectKey,
      destinationBucket: bucket,
      sizeBytes: item.sizeBytes,
      sourceEtag: item.etag,
      sha256: sourceHash,
      status: "verified",
      skipped: true,
      existingWithoutMigrationMetadata: true,
    };
  }

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: item.objectKey,
      Body: source,
      ContentLength: source.length,
      ContentType: item.contentType,
      ...(item.cacheControl ? { CacheControl: item.cacheControl } : {}),
      Metadata: {
        "migration-source-bucket": item.sourceBucket,
        "migration-source-key": item.objectKey,
        "migration-source-etag": item.etag,
        "migration-sha256": sourceHash,
      },
    }),
  );

  const verified = await verifyTarget(item, bucket, source);
  if (!metadataMatches(verified.head, item, sourceHash)) {
    throw new Error("Metadados do objeto no R2 não coincidem com o manifesto.");
  }
  return {
    sourceBucket: item.sourceBucket,
    objectKey: item.objectKey,
    destinationBucket: bucket,
    sizeBytes: item.sizeBytes,
    sourceEtag: item.etag,
    sha256: sourceHash,
    status: "verified",
    skipped: false,
  };
}

async function retryObject(item, checkpoints) {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      return await copyOne(item, checkpoints);
    } catch (error) {
      lastError = error;
      await appendJsonl(errorsPath, {
        at: new Date().toISOString(),
        sourceBucket: item.sourceBucket,
        objectKey: item.objectKey,
        attempt,
        error: redactError(error),
      });
      if (attempt < maxRetries) await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

async function listAllObjects(bucket) {
  const objects = [];
  let continuationToken;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
      }),
    );
    objects.push(...(page.Contents ?? []));
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    if (page.IsTruncated && !continuationToken) throw new Error("R2 listagem truncada sem cursor.");
  } while (continuationToken);
  return objects;
}

async function checkPublicUrl(item) {
  const url = publicObjectUrl(config.publicBaseUrl, item.objectKey);
  const response = await fetch(url, { method: "HEAD", redirect: "follow" });
  return {
    urlStatus: response.status,
    urlContentType: response.headers.get("content-type"),
    urlContentLength: Number(response.headers.get("content-length") ?? -1),
    urlOk: response.ok,
  };
}

const results = [];
const failures = [];
let completed = 0;

if (values.transfer) {
  for (const bucket of [config.publicBucket, config.privateBucket]) {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  }
  const checkpoints = await readCheckpoint();
  for (let start = 0; start < manifest.length; start += batchSize) {
    const batch = manifest.slice(start, start + batchSize);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, batch.length) }, async () => {
      while (true) {
        const index = cursor;
        cursor += 1;
        if (index >= batch.length) return;
        const item = batch[index];
        try {
          const result = await retryObject(item, checkpoints);
          checkpoints.set(objectIdentity(item), result);
          await appendJsonl(checkpointPath, result);
          results.push(result);
          completed += 1;
        } catch (error) {
          const failure = {
            sourceBucket: item.sourceBucket,
            objectKey: item.objectKey,
            destinationBucket: targetBucket(item),
            sizeBytes: item.sizeBytes,
            status: "failed",
            error: redactError(error),
          };
          failures.push(failure);
          await appendJsonl(checkpointPath, failure);
          completed += 1;
        }
      }
    });
    await Promise.all(workers);
    console.log(`Lote ${Math.floor(start / batchSize) + 1}: ${Math.min(start + batch.length, manifest.length)}/${manifest.length} processados.`);
  }
} else {
  for (const bucket of [config.publicBucket, config.privateBucket]) {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  }
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, manifest.length) }, async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= manifest.length) return;
      const item = manifest[index];
      try {
        const source = await sourceBuffer(item);
        const bucket = targetBucket(item);
        const verified = await verifyTarget(item, bucket, source);
        const result = {
          sourceBucket: item.sourceBucket,
          objectKey: item.objectKey,
          destinationBucket: bucket,
          sizeBytes: item.sizeBytes,
          sourceEtag: item.etag,
          sha256: verified.sha256,
          status: "verified",
        };
        if (item.privacy === "public" && values["check-public-urls"]) {
          Object.assign(result, await checkPublicUrl(item));
          if (!result.urlOk || result.urlContentLength !== item.sizeBytes) {
            throw new Error(`URL pública falhou: HTTP ${result.urlStatus}, bytes ${result.urlContentLength}.`);
          }
        }
        results.push(result);
      } catch (error) {
        failures.push({
          sourceBucket: item.sourceBucket,
          objectKey: item.objectKey,
          destinationBucket: targetBucket(item),
          sizeBytes: item.sizeBytes,
          status: "failed",
          error: redactError(error),
        });
      }
      completed += 1;
      if (completed % batchSize === 0 || completed === manifest.length) {
        console.log(`Verificação: ${completed}/${manifest.length}.`);
      }
    }
  });
  await Promise.all(workers);
}

await logWrite;
await writeFile(rowsPath, `${results.map((result) => JSON.stringify(result)).join("\n")}${results.length ? "\n" : ""}`, "utf8");

let destinationCounts = {};
let missingObjects = [];
let extraObjects = [];
if (values.verify) {
  const expectedByBucket = new Map([
    [config.publicBucket, manifest.filter((item) => item.privacy === "public")],
    [config.privateBucket, manifest.filter((item) => item.privacy === "private")],
  ]);
  for (const [bucket, items] of expectedByBucket) {
    const actual = await listAllObjects(bucket);
    const actualKeys = new Set(actual.map((object) => object.Key));
    const expectedKeys = new Set(items.map((item) => item.objectKey));
    destinationCounts[bucket] = {
      objects: actual.length,
      bytes: actual.reduce((total, object) => total + Number(object.Size ?? 0), 0),
    };
    for (const key of expectedKeys) if (!actualKeys.has(key)) missingObjects.push({ bucket, key });
    for (const key of actualKeys) if (!expectedKeys.has(key)) extraObjects.push({ bucket, key });
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  mode: values.transfer ? "transfer" : "verify",
  sourceManifest: path.resolve(manifestPath),
  source: summary,
  processed: completed,
  verified: results.filter((item) => item.status === "verified").length,
  skippedVerified: results.filter((item) => item.skipped).length,
  failed: failures.length,
  destinationCounts,
  missingObjects,
  extraObjects,
  exception: "Não bloqueia a transferência: uma referência ativa de produto digital não tem objeto correspondente na origem; não será recuperada nem alterada.",
};
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

console.log(
  JSON.stringify(
    {
      mode: report.mode,
      processed: report.processed,
      verified: report.verified,
      failed: report.failed,
      reportPath,
      checkpointPath,
      errorsPath,
    },
    null,
    2,
  ),
);

if (failures.length || missingObjects.length || extraObjects.length) process.exitCode = 1;
