import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("banner uploader offers separate camera and gallery inputs", () => {
  const uploader = read("src/components/ImageUploader.tsx");
  const customize = read("src/routes/painel.personalizar.tsx");
  const highlights = read("src/components/StorefrontHighlights.tsx");

  assert.match(uploader, /cameraAndGallery\?: boolean/);
  assert.match(uploader, /capture="environment"/);
  assert.match(uploader, /accept="image\/\*"/);
  assert.match(uploader, /forms\.uploader\.takePhoto/);
  assert.match(uploader, /forms\.uploader\.chooseFromGallery/);
  assert.match(customize, /cameraAndGallery/);
  assert.match(
    customize,
    /StorefrontHighlightsManager catalogId=\{catalog\.id\} userId=\{user\.id\}/,
  );
  assert.match(highlights, /getUserMedia/);
  assert.match(highlights, /accept="image\/\*"/);
  assert.match(highlights, /capture="environment"/);
  assert.match(highlights, /Choose from gallery|choosePhoto/);
  assert.match(highlights, /image_urls: mediaItems/);
  assert.match(highlights, /accept="\.mp4,video\/mp4"/);
  assert.match(highlights, /MAX_PRODUCT_VIDEO_BYTES/);
  assert.match(highlights, /uploadProductVideoAssets/);
  assert.match(highlights, /videoPath: uploaded!\.videoPath/);
});

test("banners remain separate from Instagram-style highlights and stories", () => {
  const catalog = read("src/routes/c.$slug.tsx");
  const bannerCarousel = read("src/components/StorefrontBannerCarousel.tsx");
  const highlights = read("src/components/StorefrontHighlights.tsx");
  const messages = read("src/i18n/namespaces/catalog.ts");
  const customizeMessages = read("src/i18n/namespaces/customize.ts");

  assert.match(catalog, /\.from\("catalog_highlights"\)/);
  assert.match(catalog, /\.eq\("is_active", true\)/);
  assert.match(catalog, /<StorefrontBannerCarousel/);
  assert.match(catalog, /<StorefrontHighlights/);
  assert.match(catalog, /banner_enabled/);
  assert.match(bannerCarousel, /h-44 w-full rounded-2xl object-cover/);
  assert.match(bannerCarousel, /banner\.href/);
  assert.match(highlights, /rounded-full border-2 border-background object-cover/);
  assert.match(
    highlights,
    /size-\[min\(3\.5rem,100%\)\][^"]*overflow-hidden rounded-full/,
  );
  assert.match(highlights, /aspect-square rounded-full border-2 border-background object-cover/);
  assert.match(highlights, /role="dialog"/);
  assert.match(highlights, /onComplete/);
  assert.match(highlights, /setInterval\(\(\) => \{/);
  assert.match(
    highlights,
    /<video[\s\S]*?autoPlay[\s\S]*?controls[\s\S]*?onEnded=\{advanceMedia\}/,
  );
  assert.match(catalog, /<WelcomePage\s+catalog=\{loadedCatalog\}\s+banners=/);
  assert.match(catalog, /<StorefrontHighlights\s+highlights=\{highlights\}/);
  assert.match(messages, /title: "Destaques"/);
  assert.match(customizeMessages, /title: "Destaques da vitrine"/);
  assert.match(customizeMessages, /Choose from gallery/);
  assert.match(highlights, /DropdownMenuTrigger/);
  assert.match(highlights, /onSelect=\{\(\) => editHighlight\(highlight\)\}/);
  assert.match(highlights, /update\(\{ title: cleanTitle, image_url: nextCoverUrl \}\)/);
  assert.match(highlights, /coverInput\.current\?\.click\(\)/);
  assert.match(highlights, /onClick=\{\(\) => setCoverUrl\(choice\.url\)\}/);
});

test("highlight titles wrap and remain fully visible in the storefront and panel", () => {
  const highlights = read("src/components/StorefrontHighlights.tsx");

  assert.match(highlights, /no-scrollbar flex gap-2 overflow-x-auto pb-1/);
  assert.match(highlights, /width: "calc\(\(100% - 2rem\) \/ 5\)"/);
  assert.match(highlights, /size-\[min\(3\.5rem,100%\)\]/);
  assert.doesNotMatch(highlights, /category-filter-scroll flex gap-4/);
  assert.match(
    highlights,
    /w-full whitespace-normal break-words text-\[10px\] font-medium leading-tight text-foreground/,
  );
  assert.match(
    highlights,
    /min-w-0 flex-1 whitespace-normal break-words text-sm font-semibold leading-snug drop-shadow/,
  );
  assert.doesNotMatch(highlights, /truncate[^"\n]*\{highlight\.title\}/);
});

test("coupon shortcut in the panel opens the dedicated coupon manager", () => {
  const dashboard = read("src/routes/painel.index.tsx");
  const route = read("src/routes/painel.cupons.tsx");
  const products = read("src/routes/painel.produtos.tsx");

  assert.match(dashboard, /to="\/painel\/cupons"/);
  assert.match(dashboard, /panel\.coupons\.shortcut/);
  assert.match(route, /createFileRoute\("\/painel\/cupons"\)/);
  assert.doesNotMatch(route, /throw redirect/);
  assert.match(route, /coupon_active: draft\.active/);
  assert.match(route, /coupon_code: code/);
  assert.match(route, /panel\.coupons\.productHint/);
  assert.match(products, /coupon_active/);
});
