import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { r2KeyFromUrl, r2PublicUrl } from "../src/lib/r2Urls.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

const PUBLIC_HOST = "pub-45940adc6219422191ad94af234c59de.r2.dev";
const BASE = `https://${PUBLIC_HOST}`;

async function withEnv<T>(vars: Record<string, string>, fn: () => Promise<T> | T): Promise<T> {
  const had = "Deno" in globalThis;
  const previous = (globalThis as { Deno?: unknown }).Deno;
  (globalThis as { Deno: unknown }).Deno = { env: { get: (key: string) => vars[key] } };
  try {
    return await fn();
  } finally {
    if (had) (globalThis as { Deno: unknown }).Deno = previous;
    else delete (globalThis as { Deno?: unknown }).Deno;
  }
}

test("URLs públicas do R2 preservam chaves e caracteres codificados", () => {
  assert.equal(r2PublicUrl("user/foto legal (1).png"), `${BASE}/user/foto%20legal%20%281%29.png`);
  assert.equal(r2KeyFromUrl(`${BASE}/user/foto%20legal%20%281%29.png`), "user/foto legal (1).png");
  assert.equal(
    r2KeyFromUrl(
      `https://vitrinecriativa.link/cdn-cgi/image/width=400,fit=contain,format=webp,quality=82/${BASE}/user/foto.png`,
    ),
    "user/foto.png",
  );
  assert.equal(r2KeyFromUrl("https://example.com/user/foto.png"), null);
  assert.equal(r2KeyFromUrl(`${BASE}/user/%2F..%2Fsecreto.pdf`), null);
  assert.equal(r2KeyFromUrl(null), null);
});

test("assinatura SigV4 do R2 ordena cabeçalhos e usa UNSIGNED-PAYLOAD", async () => {
  const { presignR2, r2Config } = await import("../supabase/functions/_shared/r2.ts");
  await withEnv(
    {
      R2_ACCOUNT_ID: "conta-teste",
      R2_ACCESS_KEY_ID: "ak-teste",
      R2_SECRET_ACCESS_KEY: "sk-teste",
    },
    async () => {
      const cfg = r2Config();
      assert.equal(cfg.publicBucket, "vitrine-criativa");
      assert.equal(cfg.privateBucket, "vitrine-private");
      const url = new URL(
        await presignR2(
          {
            bucket: "private",
            key: "user/catalog/arquivo.pdf",
            method: "PUT",
            contentType: "application/pdf",
            cacheControl: "public, max-age=31536000, immutable",
            expiresSeconds: 900,
            now: new Date("2026-12-31T12:00:00Z"),
          },
          cfg,
        ),
      );
      assert.equal(url.host, "conta-teste.r2.cloudflarestorage.com");
      assert.equal(url.pathname, "/vitrine-private/user/catalog/arquivo.pdf");
      assert.equal(url.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
      assert.equal(url.searchParams.get("X-Amz-Expires"), "900");
      assert.equal(url.searchParams.get("X-Amz-SignedHeaders"), "cache-control;content-type;host");
      assert.equal(
        url.searchParams.get("X-Amz-Credential"),
        "ak-teste/20261231/auto/s3/aws4_request",
      );
      assert.match(url.searchParams.get("X-Amz-Signature") ?? "", /^[0-9a-f]{64}$/);
      const get = new URL(
        await presignR2(
          {
            bucket: "private",
            key: "user/catalog/arquivo.pdf",
            method: "GET",
            expiresSeconds: 300,
            responseContentDisposition: "attachment",
          },
          cfg,
        ),
      );
      assert.equal(get.searchParams.get("response-content-disposition"), "attachment");
      assert.equal(get.searchParams.get("X-Amz-SignedHeaders"), "host");
    },
  );
});

test("medição de uso do R2 soma bytes paginados e não expõe chaves", async () => {
  const { measureR2Bucket } = await import("../supabase/functions/_shared/r2.ts");
  const cfg = {
    accountId: "conta-teste",
    accessKeyId: "ak-teste",
    secretAccessKey: "sk-teste",
    publicBucket: "vitrine-criativa",
    privateBucket: "vitrine-private",
    publicBaseUrl: BASE,
  };
  const calls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    calls.push(url.searchParams.get("continuation-token") ?? "first");
    const xml = calls.length === 1
      ? `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
          <Contents><Key>a/segredo.pdf</Key><Size>100</Size></Contents>
          <Contents><Key>b/foto.png</Key><Size>250</Size></Contents>
          <IsTruncated>true</IsTruncated><NextContinuationToken>tok&amp;1</NextContinuationToken>
        </ListBucketResult>`
      : `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
          <Contents><Key>c/video.mp4</Key><Size>650</Size></Contents>
          <IsTruncated>false</IsTruncated>
        </ListBucketResult>`;
    return new Response(xml, { status: 200 });
  }) as typeof fetch;
  try {
    const result = await measureR2Bucket("private", cfg);
    assert.deepEqual(result, { bucket: "vitrine-private", objects: 3, bytes: 1000, truncated: false });
    assert.deepEqual(calls, ["first", "tok&1"]);
    assert.ok(!JSON.stringify(result).includes("segredo.pdf"));
  } finally {
    globalThis.fetch = original;
  }
});

test("Edge Function r2-storage exige autenticação e isola chaves por loja", () => {
  const fn = read("supabase/functions/r2-storage/index.ts");
  assert.match(fn, /verifyUser\(req\)/);
  assert.match(fn, /getOwnedCatalog\(userId, catalogId\)/);
  assert.match(fn, /authorizeKey\(userId, kind, key\)/);
  assert.match(fn, /headR2Object\(kind, key, config\)/);
  assert.match(fn, /OBJECT_EXISTS/);
  assert.match(fn, /MAX_PUBLIC_BYTES = 25 \* 1024 \* 1024/);
  assert.match(fn, /MAX_PRIVATE_BYTES = 50 \* 1024 \* 1024/);
  assert.match(fn, /MAX_QR_BYTES = 2 \* 1024 \* 1024/);
  assert.match(fn, /action === "presign_put"/);
  assert.match(fn, /action === "presign_get"/);
  assert.match(fn, /action === "delete"/);
  assert.match(fn, /responseContentDisposition: "attachment"/);
  assert.doesNotMatch(fn, /R2_SECRET_ACCESS_KEY.*return|accessKeyId.*json/);
});

test("frontend envia uploads para r2-storage e mantém QR/digitais privados", () => {
  const client = read("src/lib/r2Storage.ts");
  const catalog = read("src/lib/catalog.ts");
  const video = read("src/lib/productVideoStorage.ts");
  const digital = read("src/lib/digitalDelivery.ts");
  const qr = read("src/components/PixQrUploader.tsx");

  assert.match(client, /functions\/v1\/r2-storage/);
  assert.match(client, /method: "PUT"/);
  assert.match(client, /"Cache-Control": "public, max-age=31536000, immutable"/);
  assert.match(catalog, /uploadToR2\(\{\s*kind: "public"/);
  assert.match(video, /uploadToR2\(\{\s*kind: "public"/);
  assert.match(video, /r2PublicUrl\(keyOf\(path\)\)/);
  assert.match(digital, /uploadToR2\(\{\s*kind: "private"/);
  assert.match(digital, /removeFromR2\("private", path\)/);
  assert.match(qr, /uploadToR2\(\{\s*kind: "private"/);
  assert.match(qr, /signedR2Url\("private", value\)/);
});

test("Edge Functions usam URLs presignadas do R2 para arquivos privados", () => {
  const delivery = read("supabase/functions/_shared/digital_delivery.ts");
  const pix = read("supabase/functions/pix-manual/index.ts");
  assert.match(delivery, /presignR2\(\{\s*bucket: "private"/);
  assert.match(delivery, /Location: signedUrl/);
  assert.doesNotMatch(delivery, /createSignedUrl/);
  assert.match(pix, /key\.startsWith\("pix-qr\/"\)/);
  assert.match(pix, /r2PublicUrl\(key\)/);
  assert.doesNotMatch(pix, /createSignedUrl/);
});

test("deploy habilita transformações de imagem no Worker com origem R2 na allowlist", () => {
  const script = read("scripts/deploy-production-workers.ps1");
  assert.match(script, /url_transformations/);
  assert.match(script, /enabled = \$true/);
  assert.match(script, /allowed_origins = @\("pub-45940adc6219422191ad94af234c59de\.r2\.dev"\)/);
  const cors = JSON.parse(read("scripts/r2-cors.json")) as {
    rules: Array<{ allowed: { origins: string[]; methods: string[] } }>;
  };
  assert.ok(cors.rules[0]?.allowed.origins.includes("https://vitrinecriativa.link"));
  assert.ok(cors.rules[0]?.allowed.methods.includes("PUT"));
});
