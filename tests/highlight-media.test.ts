import assert from "node:assert/strict";
import test from "node:test";

import { highlightMediaPoster, parseHighlightMedia } from "../src/lib/highlightMedia.ts";

test("keeps legacy highlight image URL arrays readable", () => {
  assert.deepEqual(parseHighlightMedia(["legacy-a.jpg", "legacy-b.jpg"], "fallback.jpg"), [
    { type: "image", url: "legacy-a.jpg" },
    { type: "image", url: "legacy-b.jpg" },
  ]);
});

test("parses mixed image and video story media and returns a video poster for circles", () => {
  const media = parseHighlightMedia(
    [
      "cover.jpg",
      {
        type: "video",
        url: "https://cdn.example/highlight.mp4",
        posterUrl: "https://cdn.example/highlight-poster.jpg",
        videoPath: "user/video.mp4",
        posterPath: "user/poster.jpg",
      },
    ],
    "fallback.jpg",
  );

  assert.equal(media.length, 2);
  assert.deepEqual(media[0], { type: "image", url: "cover.jpg" });
  assert.equal(media[1]?.type, "video");
  assert.equal(
    media[1] && highlightMediaPoster(media[1]),
    "https://cdn.example/highlight-poster.jpg",
  );
});

test("falls back to the existing cover if media JSON is missing or invalid", () => {
  assert.deepEqual(parseHighlightMedia(null, "cover.jpg"), [{ type: "image", url: "cover.jpg" }]);
  assert.deepEqual(parseHighlightMedia([{ type: "video", url: "broken.mp4" }], "cover.jpg"), [
    { type: "image", url: "cover.jpg" },
  ]);
});
