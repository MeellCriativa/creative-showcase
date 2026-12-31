import { supabase } from "@/integrations/supabase/client";
import { r2KeyFromUrl, r2PublicUrl } from "@/lib/r2Urls";

export { R2_HOST, R2_PUBLIC_BASE_URL, r2KeyFromUrl, r2PublicUrl } from "@/lib/r2Urls";

/**
 * Cliente de upload/download no Cloudflare R2.
 *
 * O navegador pede uma URL S3 presignada à Edge Function `r2-storage`
 * (autenticada com a sessão do lojista) e envia o arquivo diretamente ao R2,
 * sem passar pelo limite de 6 MB das Edge Functions e sem expor credenciais.
 */

export type R2Kind = "public" | "private";

const FUNCTIONS_URL = `${import.meta.env["VITE_SUPABASE_URL"]}/functions/v1/r2-storage`;

async function callR2Storage(
  action: "presign_put" | "presign_get" | "delete",
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sessão expirada. Entre novamente.");
  const response = await fetch(`${FUNCTIONS_URL}?action=${action}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const error = new Error(String(payload["error"] ?? "Falha no storage")) as Error & {
      code?: string;
    };
    const code = payload["code"];
    if (typeof code === "string") error.code = code;
    throw error;
  }
  return payload;
}

export type R2UploadResult = {
  key: string;
  kind: R2Kind;
  publicUrl: string | null;
  existing: boolean;
};

/** Faz upload direto ao R2. Se a chave (content-addressed) já existir, reutiliza. */
export async function uploadToR2(input: {
  kind: R2Kind;
  key: string;
  file: Blob;
  contentType: string;
}): Promise<R2UploadResult> {
  let presigned: Record<string, unknown>;
  try {
    presigned = await callR2Storage("presign_put", {
      kind: input.kind,
      key: input.key,
      contentType: input.contentType,
      sizeBytes: input.file.size,
    });
  } catch (error) {
    if ((error as Error & { code?: string }).code === "OBJECT_EXISTS") {
      return {
        key: input.key,
        kind: input.kind,
        publicUrl: input.kind === "public" ? r2PublicUrl(input.key) : null,
        existing: true,
      };
    }
    throw error;
  }
  const uploadUrl = String(presigned["uploadUrl"] ?? "");
  if (!uploadUrl) throw new Error("URL de upload não recebida");
  const response = await fetch(uploadUrl, {
    method: "PUT",
    body: input.file,
    headers: {
      "Content-Type": input.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
  if (!response.ok) throw new Error(`Upload R2 falhou (${response.status})`);
  return {
    key: input.key,
    kind: input.kind,
    publicUrl:
      typeof presigned["publicUrl"] === "string" ? (presigned["publicUrl"] as string) : null,
    existing: false,
  };
}

/** Remove objeto do R2 (best-effort no painel; não bloqueia o fluxo principal). */
export async function removeFromR2(kind: R2Kind, key: string | null | undefined): Promise<void> {
  if (!key) return;
  const normalized = r2KeyFromUrl(key) ?? key;
  await callR2Storage("delete", { kind, key: normalized });
}

/** URL assinada curta para leitura de arquivo privado no painel. */
export async function signedR2Url(kind: R2Kind, key: string): Promise<string> {
  const normalized = r2KeyFromUrl(key) ?? key;
  const result = await callR2Storage("presign_get", { kind, key: normalized });
  const url = String(result["url"] ?? "");
  if (!url) throw new Error("URL assinada não recebida");
  return url;
}
