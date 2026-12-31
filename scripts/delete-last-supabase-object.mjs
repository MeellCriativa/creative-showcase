import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
for (const envFile of [path.join(ROOT, ".env"), path.join(ROOT, ".env.r2-migration")]) {
  try {
    process.loadEnvFile(envFile);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const key = "b993d898-ff88-4d17-80d2-a8986d57d0c2/cea232d1-f652-4a45-a8c2-0bba156a5dd2.png";
const rows = (await readFile("C:/Users/USER/AppData/Local/Temp/opencode/vitrine-r2-migration/objects-report.jsonl", "utf8"))
  .trim().split(/\r?\n/).map((line) => JSON.parse(line));
const item = rows.find((row) => row.objectKey === key);
if (!item) throw new Error("Objeto ausente no relatório verificado.");

const head = await s3.send(new HeadObjectCommand({ Bucket: item.destinationBucket, Key: key }));
const meta = head.Metadata ?? {};
console.log("R2:", {
  length: Number(head.ContentLength) === item.sizeBytes,
  contentType: head.ContentType === item.contentType,
  sha256: meta["migration-sha256"] === item.sha256,
  sourceBucket: meta["migration-source-bucket"],
  sourceKey: meta["migration-source-key"] === key,
});

const dl = await supabase.storage.from(item.sourceBucket).download(key);
if (dl.error || !dl.data) {
  console.log("Origem já ausente:", dl.error?.message ?? "sem dados");
  process.exit(0);
}
const buffer = Buffer.from(await dl.data.arrayBuffer());
const hash = createHash("sha256").update(buffer).digest("hex");
console.log("Origem:", { bytes: buffer.length, sha256: hash === item.sha256 });
if (buffer.length !== item.sizeBytes || hash !== item.sha256) {
  throw new Error("Divergência de hash/tamanho; exclusão bloqueada.");
}

const removed = await supabase.storage.from(item.sourceBucket).remove([key]);
console.log("remove:", removed.error?.message ?? null, removed.data?.map((entry) => entry.name));
for (let attempt = 1; attempt <= 5; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  const after = await supabase.storage.from(item.sourceBucket).download(key);
  const { data: list } = await supabase.storage
    .from(item.sourceBucket)
    .list("b993d898-ff88-4d17-80d2-a8986d57d0c2", { search: "cea232d1-f652-4a45-a8c2-0bba156a5dd2.png" });
  console.log(`verificação ${attempt}:`, { exists: !!after.data, error: after.error?.message, list: list?.map((x) => x.name) });
  if (after.error && (!list || list.length === 0)) {
    console.log("CONFIRMADO AUSENTE");
    process.exit(0);
  }
}
throw new Error("Objeto ainda presente após 5 verificações.");
