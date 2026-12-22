-- Permite organizar várias fotos dentro de um único destaque.
BEGIN;

ALTER TABLE public.catalog_highlights
  ADD COLUMN IF NOT EXISTS image_urls jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.catalog_highlights
SET image_urls = jsonb_build_array(image_url)
WHERE CASE
  WHEN jsonb_typeof(image_urls) = 'array' THEN jsonb_array_length(image_urls) = 0
  ELSE false
END;

ALTER TABLE public.catalog_highlights
  DROP CONSTRAINT IF EXISTS catalog_highlights_image_urls_array_check;

ALTER TABLE public.catalog_highlights
  ADD CONSTRAINT catalog_highlights_image_urls_array_check
  CHECK (jsonb_typeof(image_urls) = 'array');

COMMIT;
