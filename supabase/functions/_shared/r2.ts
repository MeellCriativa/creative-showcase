/**
 * Acesso ao Cloudflare R2 via S3 SigV4 (WebCrypto, sem dependências externas).
 *
 * Usado apenas em Edge Functions:
 * - URLs assinadas de leitura (arquivos digitais privados, QR Pix)
 * - URLs assinadas de escrita (upload direto do navegador, sem limite de 6 MB)
 * - checagem de existência e exclusão de objetos
 *
 * Nenhuma credencial é enviada ao navegador nem ao banco de dados.
 */

export const R2_REGION = "auto";
export const R2_SERVICE = "s3";

export type R2BucketKind = "public" | "private";

export type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
  privateBucket: string;
  publicBaseUrl: string;
};

export function r2Config(): R2Config {
  const accountId = Deno.env.get("R2_ACCOUNT_ID") ?? "";
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID") ?? "";
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY") ?? "";
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 credentials not configured");
  }
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    publicBucket: Deno.env.get("R2_PUBLIC_BUCKET") ?? "vitrine-criativa",
    privateBucket: Deno.env.get("R2_PRIVATE_BUCKET") ?? "vitrine-private",
    publicBaseUrl:
      Deno.env.get("R2_PUBLIC_BASE_URL") ??
      "https://pub-45940adc6219422191ad94af234c59de.r2.dev",
  };
}

export function r2BucketName(kind: R2BucketKind, config: R2Config = r2Config()): string {
  return kind === "private" ? config.privateBucket : config.publicBucket;
}

/** Codificação RFC 3986 por segmento de chave S3 (sem normalizar barras). */
export function encodeR2Path(value: string): string {
  return value
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(/[!'()*]/g, (char) =>
        `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
    )
    .join("/");
}

export function r2PublicUrl(key: string, config: R2Config = r2Config()): string {
  return `${config.publicBaseUrl.replace(/\/+$/, "")}/${encodeR2Path(key)}`;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const input = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", input)));
}

async function hmac(key: Uint8Array | string, data: string): Promise<Uint8Array> {
  const keyBytes = typeof key === "string" ? new TextEncoder().encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data)));
}

function formatAmzDate(date: Date) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function canonicalQuery(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([key, value]) => [
      encodeURIComponent(key).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`),
      encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`),
    ])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

async function signingKey(config: R2Config, dateStamp: string): Promise<Uint8Array> {
  const kDate = await hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = await hmac(kDate, R2_REGION);
  const kService = await hmac(kRegion, R2_SERVICE);
  return await hmac(kService, "aws4_request");
}

function r2Endpoint(config: R2Config) {
  return `https://${config.accountId}.r2.cloudflarestorage.com`;
}

export type PresignOptions = {
  bucket: R2BucketKind;
  key: string;
  method: "GET" | "PUT" | "HEAD" | "DELETE";
  expiresSeconds?: number;
  contentType?: string;
  cacheControl?: string;
  responseContentDisposition?: string;
  now?: Date;
};

/** Gera uma URL S3 presignada (SigV4) para GET, PUT, HEAD ou DELETE. */
export async function presignR2(
  options: PresignOptions,
  config: R2Config = r2Config(),
): Promise<string> {
  const now = options.now ?? new Date();
  const { amzDate, dateStamp } = formatAmzDate(now);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeR2Path(r2BucketName(options.bucket, config))}/${encodeR2Path(options.key)}`;
  const signedHeadersList = ["host"];
  const headers: Record<string, string> = { host };
  if (options.contentType && options.method === "PUT") {
    signedHeadersList.push("content-type");
    headers["content-type"] = options.contentType;
  }
  if (options.cacheControl && options.method === "PUT") {
    signedHeadersList.push("cache-control");
    headers["cache-control"] = options.cacheControl;
  }
  signedHeadersList.sort();
  const signedHeaders = signedHeadersList.join(";");

  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${dateStamp}/${R2_REGION}/${R2_SERVICE}/aws4_request`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.min(Math.max(1, options.expiresSeconds ?? 3600), 7 * 24 * 3600)),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  if (options.responseContentDisposition && options.method === "GET") {
    query["response-content-disposition"] = options.responseContentDisposition;
  }
  const canonicalHeaders =
    signedHeadersList.map((name) => `${name}:${headers[name].trim()}\n`).join("");
  const canonicalRequest = [
    options.method,
    canonicalUri,
    canonicalQuery(query),
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const scope = `${dateStamp}/${R2_REGION}/${R2_SERVICE}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");
  const signature = hex(await hmac(await signingKey(config, dateStamp), stringToSign));
  return `${r2Endpoint(config)}${canonicalUri}?${canonicalQuery(query)}&X-Amz-Signature=${signature}`;
}

/** Executa uma chamada S3 autenticada (Authorization header) contra o R2. */
export async function signedR2Fetch(
  options: {
    bucket: R2BucketKind;
    key?: string;
    method: "GET" | "HEAD" | "PUT" | "DELETE";
    body?: string | Uint8Array;
    headers?: Record<string, string>;
    query?: Record<string, string>;
  },
  config: R2Config = r2Config(),
): Promise<Response> {
  const now = new Date();
  const { amzDate, dateStamp } = formatAmzDate(now);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const bucket = r2BucketName(options.bucket, config);
  const canonicalUri = options.key
    ? `/${encodeR2Path(bucket)}/${encodeR2Path(options.key)}`
    : `/${encodeR2Path(bucket)}`;
  const query: Record<string, string> = options.query ?? {};
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": "UNSIGNED-PAYLOAD",
    "x-amz-date": amzDate,
    ...(options.headers ?? {}),
  };
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    normalized[key.toLowerCase()] = value.trim().replace(/\s+/g, " ");
  }
  const signedHeadersList = Object.keys(normalized).sort();
  const signedHeaders = signedHeadersList.join(";");
  const canonicalHeaders = signedHeadersList.map((name) => `${name}:${normalized[name]}\n`).join("");
  const canonicalRequest = [
    options.method,
    canonicalUri,
    canonicalQuery(query),
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const scope = `${dateStamp}/${R2_REGION}/${R2_SERVICE}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");
  const signature = hex(await hmac(await signingKey(config, dateStamp), stringToSign));
  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const url = `${r2Endpoint(config)}${canonicalUri}${
    Object.keys(query).length ? `?${canonicalQuery(query)}` : ""
  }`;
  const fetchHeaders = new Headers(options.headers ?? {});
  fetchHeaders.set("x-amz-content-sha256", "UNSIGNED-PAYLOAD");
  fetchHeaders.set("x-amz-date", amzDate);
  fetchHeaders.set("Authorization", authorization);
  return await fetch(url, { method: options.method, headers: fetchHeaders, body: options.body });
}

/** Verifica se o objeto existe no R2, devolvendo o cabeçalho ou null. */
export async function headR2Object(
  bucket: R2BucketKind,
  key: string,
  config: R2Config = r2Config(),
): Promise<{ contentLength: number; contentType: string; etag: string } | null> {
  const response = await signedR2Fetch({ bucket, key, method: "HEAD" }, config);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`R2 HEAD falhou (${response.status})`);
  return {
    contentLength: Number(response.headers.get("content-length") ?? 0),
    contentType: response.headers.get("content-type") ?? "",
    etag: response.headers.get("etag") ?? "",
  };
}

export async function deleteR2Object(
  bucket: R2BucketKind,
  key: string,
  config: R2Config = r2Config(),
): Promise<void> {
  const response = await signedR2Fetch({ bucket, key, method: "DELETE" }, config);
  if (!response.ok && response.status !== 404) {
    throw new Error(`R2 DELETE falhou (${response.status})`);
  }
}

const MAX_LIST_PAGES = 50;

function decodeXml(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/** Soma quantidade e bytes de todos os objetos de um bucket via ListObjectsV2 paginado. */
export async function measureR2Bucket(
  bucket: R2BucketKind,
  config: R2Config = r2Config(),
): Promise<{ bucket: string; objects: number; bytes: number; truncated: boolean }> {
  let objects = 0;
  let bytes = 0;
  let continuationToken: string | null = null;
  let pages = 0;

  do {
    const query: Record<string, string> = { "list-type": "2", "max-keys": "1000" };
    if (continuationToken) query["continuation-token"] = continuationToken;
    const response = await signedR2Fetch({ bucket, method: "GET", query }, config);
    if (!response.ok) throw new Error(`R2 LIST falhou (${response.status})`);
    const xml = await response.text();
    const sizes = xml.matchAll(/<Contents>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g);
    for (const match of sizes) {
      objects += 1;
      bytes += Number(match[1]);
    }
    const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
    const tokenMatch = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    continuationToken = truncated && tokenMatch ? decodeXml(tokenMatch[1]) : null;
    pages += 1;
  } while (continuationToken && pages < MAX_LIST_PAGES);

  return {
    bucket: r2BucketName(bucket, config),
    objects,
    bytes,
    truncated: continuationToken !== null,
  };
}
