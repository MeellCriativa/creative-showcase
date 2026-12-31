export const SOURCE_BUCKETS = Object.freeze({
  "catalog-images": "public",
  "product-videos": "public",
  "digital-products": "private",
});

function parseCsvRows(text) {
  const input = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        value += char;
      }
      continue;
    }

    if (char === '"' && value.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(value);
      value = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[index + 1] === "\n") index += 1;
      row.push(value);
      value = "";
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
    } else {
      value += char;
    }
  }

  if (quoted) throw new Error("Inventário CSV inválido: aspas sem fechamento.");
  if (value.length > 0 || row.length > 0) {
    row.push(value);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

export function parseInventoryCsv(text) {
  const [header, ...rows] = parseCsvRows(text);
  if (!header) throw new Error("Inventário CSV vazio.");

  const columns = new Map(header.map((name, index) => [name.trim(), index]));
  const required = [
    "bucket_id",
    "bucket_public",
    "object_key",
    "size_bytes",
    "content_type",
    "etag",
    "cache_control",
  ];
  for (const column of required) {
    if (!columns.has(column)) throw new Error(`Inventário sem a coluna obrigatória ${column}.`);
  }

  const result = rows.map((cells, index) => {
    const get = (column) => cells[columns.get(column)] ?? "";
    const sourceBucket = get("bucket_id");
    const objectKey = get("object_key");
    const sizeBytes = Number(get("size_bytes"));
    const bucketAccess = SOURCE_BUCKETS[sourceBucket];

    if (!bucketAccess) throw new Error(`Bucket de origem desconhecido na linha ${index + 2}.`);
    if (!objectKey || objectKey.startsWith("/") || objectKey.includes("\0")) {
      throw new Error(`Caminho inválido no inventário, linha ${index + 2}.`);
    }
    if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 0) {
      throw new Error(`Tamanho inválido no inventário, linha ${index + 2}.`);
    }
    if (!get("content_type")) {
      throw new Error(`Content-Type ausente no inventário, linha ${index + 2}.`);
    }

    return {
      sourceBucket,
      sourcePublic: get("bucket_public").toLowerCase() === "true",
      objectKey,
      sizeBytes,
      contentType: get("content_type"),
      etag: get("etag"),
      cacheControl: get("cache_control"),
      createdAt: get("created_at"),
      updatedAt: get("updated_at"),
      privacy: bucketAccess,
    };
  });

  const seen = new Set();
  for (const item of result) {
    const identity = `${item.sourceBucket}\0${item.objectKey}`;
    if (seen.has(identity)) {
      throw new Error("Inventário contém uma chave repetida no mesmo bucket de origem.");
    }
    seen.add(identity);
  }
  return result;
}

export function destinationFor(item, { publicBucket, privateBucket }) {
  if (item.privacy === "private") return privateBucket;
  return publicBucket;
}

export function summarizeManifest(items, buckets = {}) {
  const summary = {
    objects: items.length,
    bytes: items.reduce((total, item) => total + item.sizeBytes, 0),
    public: { objects: 0, bytes: 0, bucket: buckets.publicBucket ?? "vitrine-criativa" },
    private: { objects: 0, bytes: 0, bucket: buckets.privateBucket ?? "vitrine-private" },
    bySource: {},
  };

  for (const item of items) {
    const kind = item.privacy;
    summary[kind].objects += 1;
    summary[kind].bytes += item.sizeBytes;
    const current = summary.bySource[item.sourceBucket] ?? { objects: 0, bytes: 0 };
    current.objects += 1;
    current.bytes += item.sizeBytes;
    summary.bySource[item.sourceBucket] = current;
  }

  return summary;
}

export function publicObjectUrl(baseUrl, objectKey) {
  const base = String(baseUrl).replace(/\/+$/, "");
  const encodedKey = objectKey.split("/").map(encodeURIComponent).join("/");
  return `${base}/${encodedKey}`;
}

export function objectIdentity(item) {
  return `${item.sourceBucket}\0${item.objectKey}`;
}
