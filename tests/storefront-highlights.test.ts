import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL(
    "../supabase/migrations/20261222150000_storefront_entry_and_highlights.sql",
    import.meta.url,
  ),
  "utf8",
);
const multiplePhotosMigration = readFileSync(
  new URL(
    "../supabase/migrations/20261223100000_multiple_photos_per_highlight.sql",
    import.meta.url,
  ),
  "utf8",
);
const customizePage = readFileSync(
  new URL("../src/routes/painel.personalizar.tsx", import.meta.url),
  "utf8",
);
const catalogPage = readFileSync(new URL("../src/routes/c.$slug.tsx", import.meta.url), "utf8");
const highlightsComponent = readFileSync(
  new URL("../src/components/StorefrontHighlights.tsx", import.meta.url),
  "utf8",
);

test("migration defaults to the welcome page and validates the configured storefront entry", () => {
  assert.match(
    migration,
    /ADD COLUMN IF NOT EXISTS storefront_start_page text NOT NULL DEFAULT 'welcome'/,
  );
  assert.match(migration, /CHECK \(storefront_start_page IN \('welcome', 'products'\)\)/);
  assert.match(migration, /storefront_start_page\s+FROM public\.catalogs/i);
});

test("highlights table enforces ownership and same-store product links", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.catalog_highlights/);
  assert.match(migration, /catalog_highlights_owner_insert/);
  assert.match(migration, /catalog_highlights_owner_update/);
  assert.match(migration, /catalog_highlights_owner_delete/);
  assert.match(migration, /p\.catalog_id = catalog_highlights\.catalog_id/);
  assert.match(migration, /CREATE POLICY catalog_highlights_public_read/);
});

test("multiple-photo migration preserves existing highlight photos and stores photo arrays", () => {
  assert.match(multiplePhotosMigration, /ADD COLUMN IF NOT EXISTS image_urls jsonb/);
  assert.match(multiplePhotosMigration, /jsonb_build_array\(image_url\)/);
  assert.match(multiplePhotosMigration, /catalog_highlights_image_urls_array_check/);
  assert.match(multiplePhotosMigration, /CHECK \(jsonb_typeof\(image_urls\) = 'array'\)/);
});

test("Personalizar persists the start page and offers highlights management", () => {
  assert.match(customizePage, /storefront_start_page:\s*storefrontStartPage/);
  assert.match(customizePage, /customize\.fields\.storefrontStartPage/);
  assert.match(customizePage, /<StorefrontHighlightsManager/);
});

test("public catalog opens at the configured page and renders tappable photo highlights", () => {
  assert.match(catalogPage, /catalog\?\.storefront_start_page === "products"/);
  assert.match(catalogPage, /StorefrontHighlightsStrip/);
  assert.match(catalogPage, /StorefrontHighlightViewer/);
  assert.match(highlightsComponent, /getUserMedia/);
  assert.match(highlightsComponent, /capture="environment"/);
  assert.match(highlightsComponent, /customize\.highlights\.choosePhoto/);
  assert.match(highlightsComponent, /multiple/);
  assert.match(highlightsComponent, /image_urls:\s*imageUrls/);
  assert.match(highlightsComponent, /catalog\.highlights\.photoCounter/);
  assert.match(highlightsComponent, /catalog\.highlights\.nextPhoto/);
  assert.match(highlightsComponent, /catalog\.highlights\.previousPhoto/);
});

test("stories auto-advance through photos and continue to the next highlight", () => {
  assert.match(highlightsComponent, /window\.setTimeout\(goToNext, 5000\)/);
  assert.match(highlightsComponent, /photoIndex < imageUrls\.length - 1/);
  assert.match(highlightsComponent, /highlightIndex < highlights\.length - 1/);
  assert.match(highlightsComponent, /onChangeHighlight\(highlightIndex \+ 1\)/);
});

test("direct catalog places welcome instructions and shop owner information after products", () => {
  const productGridEnd = catalogPage.indexOf("</section>", catalogPage.indexOf("products.map((product"));
  const howItWorksPosition = catalogPage.indexOf("<WelcomeHowItWorks", productGridEnd);
  const paymentMethodsPosition = catalogPage.indexOf(
    "Formas de pagamento (catalog view)",
    howItWorksPosition,
  );
  const aboutPosition = catalogPage.indexOf("<WelcomeOwnerInfo", paymentMethodsPosition);

  assert.ok(productGridEnd >= 0);
  assert.ok(howItWorksPosition > productGridEnd);
  assert.ok(paymentMethodsPosition > howItWorksPosition);
  assert.ok(aboutPosition > paymentMethodsPosition);
  assert.match(catalogPage.slice(howItWorksPosition - 200, paymentMethodsPosition), /storefront_start_page === "products"/);
  assert.match(catalogPage.slice(aboutPosition - 200, aboutPosition), /storefront_start_page === "products"/);
  assert.match(catalogPage, /storefront_start_page === "products" \? "pb-24" : ""/);
});

test("direct-to-products storefront shows its social links immediately below the banner", () => {
  const bannerPosition = catalogPage.indexOf("<BannerCarousel");
  const socialLinksPosition = catalogPage.indexOf(
    'loadedCatalog.storefront_start_page === "products"',
    bannerPosition,
  );
  const highlightsPosition = catalogPage.indexOf("<StorefrontHighlightsStrip", socialLinksPosition);

  assert.ok(bannerPosition >= 0);
  assert.ok(socialLinksPosition > bannerPosition);
  assert.ok(highlightsPosition > socialLinksPosition);
  const socialLinksBlock = catalogPage.slice(socialLinksPosition, highlightsPosition);
  assert.match(socialLinksBlock, /loadedCatalog\.instagram_url/);
  assert.match(socialLinksBlock, /loadedCatalog\.whatsapp/);
  assert.match(socialLinksBlock, /catalog\.welcome\.followInstagram/);
  assert.match(socialLinksBlock, /catalog\.whatsapp\.contactStore/);
  assert.match(socialLinksBlock, /target="_blank"/);
});
