/**
 * Confirmação de lotes do catálogo Meta.
 *
 * O `items_batch` é assíncrono: a resposta pode conter vários `handles[]` e o
 * estado por item só é conhecido quando `check_batch_request_status` devolve
 * `status: "finished"`. Nada aqui considera um item sincronizado sem essa
 * confirmação; qualquer resposta ambígua falha de forma fechada.
 *
 * Módulo puro (sem Deno, rede ou banco) para poder ser testado em Node.
 */

/** Somente mensagens construídas aqui ou códigos numéricos da Graph podem ser registrados. */
export class MetaSyncError extends Error {}

export type BatchRequest = {
  method: "CREATE" | "UPDATE" | "DELETE";
  data: { id: string; [key: string]: unknown };
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MetaSyncError("Resposta de lote da Meta inválida.");
  }
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new MetaSyncError("Lista de resultados da Meta inválida.");
  return value;
}

/**
 * Envia um lote e espera a confirmação real da Meta.
 *
 * Devolve apenas os itens recusados (retailer_id -> mensagem segura). Os itens
 * ausentes do mapa foram confirmados por um handle com estado `finished`.
 */
export async function confirmMetaBatch(
  requests: BatchRequest[],
  submit: (requests: BatchRequest[]) => Promise<unknown>,
  readStatus: (handle: string) => Promise<unknown>,
  options: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<Map<string, string>> {
  if (!requests.length) return new Map();
  const result = record(await submit(requests));
  const handles = list(result.handles);
  const ids = new Set(requests.map((request) => request.data.id));
  const failed = new Map<string, string>();

  function reject(id: unknown, code: unknown) {
    if (typeof id !== "string" || !ids.has(id)) {
      throw new MetaSyncError("Falha de lote sem item identificável.");
    }
    failed.set(id, `Item recusado pela Meta (código ${Number(code) || "indisponível"}).`);
  }

  // Erros de validação síncrona (antes da criação do handle).
  for (const raw of list(result.validation_status)) {
    const item = record(raw);
    const id = item.retailer_id ?? item.id;
    for (const error of list(item.errors)) reject(id, record(error).code);
  }

  if (!handles.length) {
    if (failed.size > 0 && failed.size === ids.size) return failed;
    throw new MetaSyncError("A Meta não confirmou a ingestão do lote.");
  }

  const deadline = Date.now() + (options.timeoutMs ?? 65_000);
  for (const handle of new Set(handles)) {
    if (typeof handle !== "string" || !handle.trim()) {
      throw new MetaSyncError("Handle Meta inválido.");
    }
    for (;;) {
      if (Date.now() >= deadline) {
        throw new MetaSyncError("Tempo limite ao confirmar o lote na Meta.");
      }
      const rows = list(record(await readStatus(handle)).data).map(record);
      const entry = rows.find((row) => row.handle === handle);
      if (!entry) throw new MetaSyncError("A Meta não retornou o status do handle solicitado.");
      const status = String(entry.status ?? "").toLowerCase();

      if (status === "finished") {
        const errors = list(entry.errors).map(record);
        const invalid = new Set(list(entry.ids_of_invalid_requests));
        for (const error of errors) {
          const id = error.id ?? error.retailer_id;
          if (id !== undefined) invalid.add(id);
        }
        const total = Number(entry.errors_total_count ?? errors.length);
        if (
          !Number.isSafeInteger(total) ||
          total < 0 ||
          total > invalid.size ||
          (errors.length > 0 && invalid.size === 0)
        ) {
          throw new MetaSyncError("A Meta informou falhas sem identificar todos os itens.");
        }
        for (const id of invalid) {
          reject(id, errors.find((error) => (error.id ?? error.retailer_id) === id)?.code);
        }
        break;
      }

      if (status === "failed" || status === "error") {
        throw new MetaSyncError("A Meta não processou o lote do catálogo.");
      }
      if (!["scheduled", "dispatched", "started"].includes(status)) {
        throw new MetaSyncError("O lote da Meta não terminou com status finished.");
      }
      await new Promise((resolve) => setTimeout(resolve, options.intervalMs ?? 2000));
    }
  }
  return failed;
}

/**
 * Paginação por chave (id > último id). Uma página curta não garante fim:
 * o PostgREST pode limitar o resultado, então só paramos quando vem vazia.
 */
export async function* metaPages<T extends { id: string }>(
  fetchPage: (after?: string) => PromiseLike<{ data: T[] | null; error: unknown }>,
): AsyncGenerator<T[]> {
  let after: string | undefined;
  for (;;) {
    const { data, error } = await fetchPage(after);
    if (error || !data) throw new MetaSyncError("Falha na leitura de uma página do catálogo.");
    if (!data.length) return;
    for (const row of data) {
      if (!row.id || (after !== undefined && row.id <= after)) {
        throw new MetaSyncError("Cursor de catálogo inválido.");
      }
      after = row.id;
    }
    yield data;
  }
}
