/**
 * Storage privado/publico no Cloudflare R2.
 *
 * O navegador nunca recebe credenciais R2: esta Edge Function valida a sessão
 * do lojista, a posse da loja e o prefixo da chave, e devolve URLs S3
 * presignadas para upload direto (sem limite de 6 MB das Edge Functions) ou
 * download de arquivos privados.
 *
 * Buckets:
 * - public (`vitrine-criativa`): imagens, capas, pôsteres e vídeos de produto
 * - private (`vitrine-private`): PDFs/arquivos digitais e QR Pix
 */
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getOwnedCatalog, verifyUser } from "../_shared/payments/db.ts";
import {
  deleteR2Object,
  headR2Object,
  presignR2,
  r2BucketName,
  r2Config,
  r2PublicUrl,
  type R2BucketKind,
} from "../_shared/r2.ts";

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_CHARS = /^[A-Za-z0-9._/-]+$/;
const MAX_PUBLIC_BYTES = 25 * 1024 * 1024;
const MAX_PRIVATE_BYTES = 50 * 1024 * 1024;
const MAX_QR_BYTES = 2 * 1024 * 1024;
const PRESIGN_PUT_SECONDS = 15 * 60;
const PRESIGN_GET_SECONDS = 60 * 60;

const ALLOWED_PUBLIC_MIME = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif",
  "image/avif", "video/mp4",
]);
const ALLOWED_PRIVATE_MIME = new Set([
  "application/pdf", "application/zip", "application/x-zip-compressed",
  "application/octet-stream", "application/x-7z-compressed", "application/vnd.rar",
  "application/x-rar-compressed", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain", "text/csv", "image/png", "image/jpeg", "image/webp", "image/gif",
  "video/mp4", "audio/mpeg", "audio/mp4",
]);

function normalizeKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim();
  if (!key || key.length > 512 || !KEY_CHARS.test(key)) return null;
  const segments = key.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;
  return key;
}

function resolveKind(value: unknown): R2BucketKind | null {
  return value === "public" || value === "private" ? value : null;
}

/**
 * Confere que a chave pertence ao usuário autenticado.
 * - `<userId>/...`: uploads de imagem, vídeo, pôster e arquivo digital
 * - `pix-qr/<catalogId>/...`: QR Pix, exige posse do catálogo
 */
async function authorizeKey(
  userId: string,
  kind: R2BucketKind,
  key: string,
): Promise<{ ok: true; catalogId: string | null; isQr: boolean } | { ok: false; reason: string }> {
  const segments = key.split("/");
  const first = segments[0] ?? "";
  const isQr = key.startsWith("pix-qr/");

  if (isQr) {
    if (kind !== "private") return { ok: false, reason: "QR Pix deve ser privado" };
    const catalogId = segments[1] ?? "";
    if (!UUID.test(catalogId) || segments.length < 3) {
      return { ok: false, reason: "Chave de QR Pix inválida" };
    }
    const owned = await getOwnedCatalog(userId, catalogId);
    return owned
      ? { ok: true, catalogId, isQr: true }
      : { ok: false, reason: "Loja não pertence ao usuário" };
  }

  if (first !== userId || segments.length < 2) {
    return { ok: false, reason: "Prefixo da chave não pertence ao usuário" };
  }
  if (kind === "private") {
    const catalogId = segments[1] ?? "";
    if (!UUID.test(catalogId)) return { ok: false, reason: "Chave privada inválida" };
    const owned = await getOwnedCatalog(userId, catalogId);
    return owned
      ? { ok: true, catalogId, isQr: false }
      : { ok: false, reason: "Loja não pertence ao usuário" };
  }
  // Arquivos públicos com chave legada em catalog-images (ex.: 5 pix_qr_path antigos)
  // são identificados pelo prefixo <userId>/ e não exigem catálogo.
  return { ok: true, catalogId: null, isQr: false };
}

async function handlePresignPut(req: Request, userId: string) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = resolveKind(body.kind);
  const key = normalizeKey(body.key);
  const contentType = typeof body.contentType === "string"
    ? body.contentType.toLowerCase().split(";")[0]?.trim() ?? ""
    : "";
  const sizeBytes = Number(body.sizeBytes);

  if (!kind || !key) return json({ error: "Parâmetros inválidos" }, 400);
  const auth = await authorizeKey(userId, kind, key);
  if (!auth.ok) return json({ error: auth.reason }, 403);

  const allowedMime = kind === "private" ? ALLOWED_PRIVATE_MIME : ALLOWED_PUBLIC_MIME;
  if (!allowedMime.has(contentType)) return json({ error: "Tipo de arquivo não permitido" }, 400);
  const maxBytes = auth.isQr ? MAX_QR_BYTES : kind === "private" ? MAX_PRIVATE_BYTES : MAX_PUBLIC_BYTES;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
    return json({ error: "Tamanho de arquivo não permitido" }, 400);
  }

  const config = r2Config();
  const existing = await headR2Object(kind, key, config);
  if (existing) return json({ error: "Objeto já existe", code: "OBJECT_EXISTS" }, 409);

  const uploadUrl = await presignR2(
    {
      bucket: kind,
      key,
      method: "PUT",
      contentType,
      cacheControl: "public, max-age=31536000, immutable",
      expiresSeconds: PRESIGN_PUT_SECONDS,
    },
    config,
  );
  return json({
    uploadUrl,
    key,
    kind,
    bucket: r2BucketName(kind, config),
    publicUrl: kind === "public" ? r2PublicUrl(key, config) : null,
    expiresIn: PRESIGN_PUT_SECONDS,
  });
}

async function handlePresignGet(req: Request, userId: string) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = resolveKind(body.kind);
  const key = normalizeKey(body.key);
  if (!kind || !key || /^https?:\/\//i.test(key)) {
    return json({ error: "Parâmetros inválidos" }, 400);
  }
  const auth = await authorizeKey(userId, kind, key);
  if (!auth.ok) return json({ error: auth.reason }, 403);
  const config = r2Config();
  if (kind === "public") return json({ url: r2PublicUrl(key, config), key, kind });
  const url = await presignR2(
    {
      bucket: kind,
      key,
      method: "GET",
      expiresSeconds: PRESIGN_GET_SECONDS,
      responseContentDisposition: "attachment",
    },
    config,
  );
  return json({ url, key, kind, expiresIn: PRESIGN_GET_SECONDS });
}

async function handleDelete(req: Request, userId: string) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = resolveKind(body.kind);
  const key = normalizeKey(body.key);
  if (!kind || !key) return json({ error: "Parâmetros inválidos" }, 400);
  const auth = await authorizeKey(userId, kind, key);
  if (!auth.ok) return json({ error: auth.reason }, 403);
  await deleteR2Object(kind, key);
  return json({ deleted: true, key, kind });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const user = await verifyUser(req);
  if (!user) return json({ error: "Unauthorized" }, 401);

  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  try {
    if (action === "presign_put") return await handlePresignPut(req, user.id);
    if (action === "presign_get") return await handlePresignGet(req, user.id);
    if (action === "delete") return await handleDelete(req, user.id);
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("[r2-storage] error", error instanceof Error ? error.message : "unknown");
    return json({ error: "Falha no storage" }, 500);
  }
});
