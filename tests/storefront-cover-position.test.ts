import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { verticalObjectPosition, verticalPositionPercent } from "../src/lib/imagePosition.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("legacy banner percentages are applied vertically in storefront CSS", () => {
  assert.equal(verticalObjectPosition("25%"), "center 25%");
  assert.equal(verticalObjectPosition("100%"), "center 100%");
  assert.equal(verticalObjectPosition("center"), "center");
  assert.equal(verticalObjectPosition("40% 70%"), "40% 70%");
  assert.equal(verticalPositionPercent("75%"), 75);
  assert.equal(verticalPositionPercent("center 35%"), 35);
  assert.equal(verticalPositionPercent("center"), 50);
});

test("existing banner positions use the same vertical focal point in carousel and checkout", () => {
  const carousel = read("src/components/StorefrontBannerCarousel.tsx");
  const checkout = read("src/components/CheckoutDesignEditor.tsx");
  const storefront = read("src/routes/c.$slug.tsx");

  assert.match(carousel, /verticalObjectPosition\(banner\.object_position\)/);
  assert.match(checkout, /verticalObjectPosition\(config\.banner\.objectPosition\)/);
  assert.match(storefront, /verticalObjectPosition\(checkoutBanner\.objectPosition\)/);
});

test("cover focal point is editable, saved, and used by both storefront cover screens", () => {
  const personalize = read("src/routes/painel.personalizar.tsx");
  const storefront = read("src/routes/c.$slug.tsx");
  const messages = read("src/i18n/namespaces/customize.ts");

  assert.match(personalize, /setCoverPosition\(catalog\.cover_object_position \?\? "50%"\)/);
  assert.match(personalize, /cover_object_position: coverPosition/);
  assert.match(personalize, /imageUrl=\{cover\[0\]\}[\s\S]*?onChange=\{setCoverPosition\}/);
  assert.equal(
    (
      storefront.match(
        /objectPosition: `center \$\{(?:loadedCatalog|catalog)\.cover_object_position/g,
      ) ?? []
    ).length,
    2,
  );
  assert.match(messages, /coverPositionHint:/);
});

test("cover position migration keeps catalogs_public grants and appends a validated percentage", () => {
  const migration = read("supabase/migrations/20261230100000_storefront_cover_position.sql");

  assert.match(
    migration,
    /ADD COLUMN IF NOT EXISTS cover_object_position text NOT NULL DEFAULT '50%'/,
  );
  assert.match(migration, /CHECK \(cover_object_position ~ '\^\(100\|\[0-9\]\{1,2\}\)%\$'\)/);
  assert.match(migration, /column_name <> 'cover_object_position'/);
  assert.match(migration, /SELECT %s, cover_object_position FROM public\.catalogs/);
  assert.match(migration, /GRANT SELECT ON public\.catalogs_public TO anon, authenticated/);
});
