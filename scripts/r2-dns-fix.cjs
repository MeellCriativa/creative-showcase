/**
 * Contorna falhas intermitentes do resolvedor DNS do Windows para o endpoint
 * S3 do Cloudflare R2 durante a migração (getaddrinfo ENOTFOUND).
 *
 * Uso: NODE_OPTIONS="-r ./scripts/r2-dns-fix.cjs" node scripts/migrate-storage-to-r2.mjs ...
 * Não afeta nenhum outro hostname nem credenciais.
 */
const dns = require("node:dns");
const dnsPromises = require("node:dns/promises");

const R2_HOST = "0fcc74597b192582e5a935ac7af4df0f.r2.cloudflarestorage.com";
const originalLookup = dns.lookup;

dnsPromises.setServers(["1.1.1.1", "8.8.8.8"]);

let cached = null;
let inflight = null;

async function resolveR2() {
  if (cached) return cached;
  if (!inflight) {
    inflight = dnsPromises
      .resolve4(R2_HOST)
      .then((addresses) => {
        if (!addresses.length) throw new Error("Sem endereços IPv4 para R2");
        cached = addresses;
        return addresses;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

dns.lookup = function lookup(hostname, options, callback) {
  if (typeof hostname === "string" && hostname.toLowerCase() === R2_HOST) {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "function" ? {} : options ?? {};
    resolveR2()
      .then((addresses) => {
        const address = addresses[Math.floor(Math.random() * addresses.length)];
        if (typeof cb !== "function") return;
        if (opts.all) {
          cb(null, addresses.map((addr) => ({ address: addr, family: 4 })));
        } else {
          cb(null, address, 4);
        }
      })
      .catch((error) => {
        if (typeof cb === "function") cb(error);
      });
    return;
  }
  return originalLookup.call(dns, hostname, options, callback);
};
