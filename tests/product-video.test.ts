import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  MAX_PRODUCT_VIDEO_BYTES,
  buildProductGallery,
  clampProductVideoPosition,
  hasMp4FileTypeBox,
  validateProductVideoMetadata,
} from "../src/lib/productVideoPure.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("accepts MP4 metadata under the 25 MiB ceiling, including an empty browser MIME", () => {
  assert.equal(
    validateProductVideoMetadata({
      name: "demo.MP4",
      type: "video/mp4",
      size: MAX_PRODUCT_VIDEO_BYTES,
    }),
    null,
  );
  assert.equal(validateProductVideoMetadata({ name: "demo.mp4", type: "", size: 1024 }), null);
});

test("rejects unsupported format, oversized and empty video files", () => {
  assert.equal(
    validateProductVideoMetadata({ name: "demo.mov", type: "video/quicktime", size: 10 }),
    "unsupported-format",
  );
  assert.equal(
    validateProductVideoMetadata({ name: "demo.mp4", type: "video/quicktime", size: 10 }),
    "unsupported-format",
  );
  assert.equal(
    validateProductVideoMetadata({
      name: "demo.mp4",
      type: "video/mp4",
      size: MAX_PRODUCT_VIDEO_BYTES + 1,
    }),
    "file-too-large",
  );
  assert.equal(
    validateProductVideoMetadata({ name: "demo.mp4", type: "video/mp4", size: 0 }),
    "invalid-mp4",
  );
});

test("checks the MP4 file-type box in the file header", () => {
  assert.equal(hasMp4FileTypeBox(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])), true);
  assert.equal(hasMp4FileTypeBox(new Uint8Array([0, 0, 0, 24, 0x6d, 0x6f, 0x6f, 0x76])), false);
  assert.equal(hasMp4FileTypeBox(new Uint8Array([0, 0, 0, 24])), false);
});

test("clamps the zero-based video slot to the image gallery bounds", () => {
  assert.equal(clampProductVideoPosition(-5, 3), 0);
  assert.equal(clampProductVideoPosition(2.9, 3), 2);
  assert.equal(clampProductVideoPosition(99, 3), 3);
  assert.equal(clampProductVideoPosition(Number.NaN, 3), 3);
});

test("inserts the video at the selected slot without changing the image sequence", () => {
  const gallery = buildProductGallery(["a.jpg", "b.jpg", "c.jpg"], {
    videoUrl: "video.mp4",
    posterUrl: "poster.jpg",
    position: 2,
  });
  assert.deepEqual(
    gallery.map((media) =>
      media.type === "video" ? `video:${media.posterUrl}` : `image:${media.imageUrl}`,
    ),
    ["image:a.jpg", "image:b.jpg", "video:poster.jpg", "image:c.jpg"],
  );
  assert.deepEqual(
    buildProductGallery(["a.jpg"], null).map((media) => media.type),
    ["image"],
  );
});

test("migration limits uploads and scopes write/delete policies to the authenticated owner", () => {
  const migration = read("/supabase/migrations/20261222150000_product_video_gallery.sql");
  assert.match(migration, /file_size_limit,[\s\S]+?52428800/i);
  assert.match(migration, /array\['video\/mp4'\]/i);
  assert.match(migration, /storage\.foldername\(name\)\)\[1\]\s*=\s*auth\.uid\(\)::text/i);
  assert.match(migration, /product_videos_owner_insert/i);
  assert.match(migration, /product_videos_owner_delete/i);
  assert.match(migration, /product_videos_public_read/i);
});

test("25 MiB cap is enforced by the storage bucket and product metadata", () => {
  const migration = read("/supabase/migrations/20261224100000_limit_video_uploads_to_25mb.sql");
  assert.equal(MAX_PRODUCT_VIDEO_BYTES, 25 * 1024 * 1024);
  assert.match(migration, /file_size_limit\s*=\s*26214400/);
  assert.match(migration, /video_size_bytes between 1 and 26214400/i);
  assert.match(migration, /metadata->>'size'/);
});

test("uploads content-addressed MP4 and generated poster, then removes only unreferenced files", () => {
  const storage = read("/src/lib/productVideoStorage.ts");
  const panel = read("/src/routes/painel.produtos.tsx");
  const editor = read("/src/components/ProductVideoEditor.tsx");
  assert.match(storage, /crypto\.subtle\.digest\("SHA-256"/);
  assert.match(storage, /contentType:\s*"video\/mp4"/);
  assert.match(storage, /uploadToR2\(\{\s*kind: "public"/);
  assert.match(storage, /contentType:\s*"image\/jpeg"/);
  assert.match(storage, /\.eq\("video_path", videoPath\)/);
  assert.match(storage, /\.eq\("video_poster_path", posterPath\)/);
  assert.match(storage, /isReferencedByHighlight\("videoPath", videoPath\)/);
  assert.match(storage, /contains\("image_urls", \[\{ \[field\]: path \}\]\)/);
  assert.match(panel, /uploadProductVideoAssets/);
  assert.match(panel, /removeProductVideoAssetsIfUnused/);
  assert.match(panel, /video_path:\s*videoPath/);
  assert.match(editor, /onChange\(null\)/);
  assert.match(editor, /t\("products\.video\.replace"\)/);
});

test("public gallery defers loading the video and provides native mobile playback controls", () => {
  const route = read("/src/routes/c.$slug.tsx");
  assert.match(route, /PRODUCT_QUERY_COLUMNS_WITHOUT_VIDEO/);
  assert.match(
    route,
    /video_path,video_poster_path,video_position,video_size_bytes,video_checksum/,
  );
  assert.match(route, /preload="none"/);
  assert.match(route, /controls/);
  assert.match(route, /playsInline/);
  assert.match(route, /videoPlayerOpen/);
  assert.doesNotMatch(route, /<video[^>]*autoPlay/i);
});
