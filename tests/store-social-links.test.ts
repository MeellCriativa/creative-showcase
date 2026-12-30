import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { resolveStoreSocialLinks } from "../src/lib/storeSocialLinks.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("Facebook links pasted into the old Instagram field become Facebook links", () => {
  assert.deepEqual(
    resolveStoreSocialLinks("https://www.facebook.com/minhaloja", null),
    {
      instagramUrl: null,
      facebookUrl: "https://www.facebook.com/minhaloja",
    },
  );
});

test("Facebook and Instagram links stay independent when both are configured", () => {
  assert.deepEqual(
    resolveStoreSocialLinks(
      "https://instagram.com/minhaloja",
      "https://facebook.com/minhaloja",
    ),
    {
      instagramUrl: "https://instagram.com/minhaloja",
      facebookUrl: "https://facebook.com/minhaloja",
    },
  );
});

test("public welcome and catalog pages render a dedicated Facebook button", () => {
  const page = read("src/routes/c.$slug.tsx");

  assert.equal((page.match(/catalog\.welcome\.followFacebook/g) ?? []).length, 2);
  assert.match(page, /resolveStoreSocialLinks\(catalog\.instagram_url, catalog\.facebook_url\)/);
  assert.match(page, /resolveStoreSocialLinks\([\s\S]*?loadedCatalog\.facebook_url/);
});

test("customization stores Instagram and Facebook separately and migrates old Facebook links", () => {
  const panel = read("src/routes/painel.personalizar.tsx");
  const migration = read("supabase/migrations/20261230120000_add_catalog_facebook_url.sql");

  assert.match(panel, /facebook_url: socialLinks\.facebookUrl/);
  assert.match(panel, /customize\.fields\.facebook/);
  assert.match(migration, /add column if not exists facebook_url text/i);
  assert.match(migration, /set facebook_url = instagram_url,\s+instagram_url = null/i);
  assert.match(migration, /create or replace view public\.catalogs_public/i);
});
