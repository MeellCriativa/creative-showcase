-- Configuração da página inicial da vitrine e destaques em formato de Stories.
BEGIN;

ALTER TABLE public.catalogs
  ADD COLUMN IF NOT EXISTS storefront_start_page text NOT NULL DEFAULT 'welcome';

ALTER TABLE public.catalogs
  DROP CONSTRAINT IF EXISTS catalogs_storefront_start_page_check;

ALTER TABLE public.catalogs
  ADD CONSTRAINT catalogs_storefront_start_page_check
  CHECK (storefront_start_page IN ('welcome', 'products'));

CREATE TABLE IF NOT EXISTS public.catalog_highlights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_id uuid NOT NULL REFERENCES public.catalogs(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 30),
  image_url text NOT NULL CHECK (char_length(trim(image_url)) > 0),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS catalog_highlights_public_order_idx
  ON public.catalog_highlights (catalog_id, position)
  WHERE is_active = true;

ALTER TABLE public.catalog_highlights ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.catalog_highlights FROM PUBLIC, anon;

DROP POLICY IF EXISTS catalog_highlights_public_read ON public.catalog_highlights;
CREATE POLICY catalog_highlights_public_read
  ON public.catalog_highlights
  FOR SELECT TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS catalog_highlights_authenticated_read ON public.catalog_highlights;
CREATE POLICY catalog_highlights_authenticated_read
  ON public.catalog_highlights
  FOR SELECT TO authenticated
  USING (
    is_active = true
    OR EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS catalog_highlights_owner_insert ON public.catalog_highlights;
CREATE POLICY catalog_highlights_owner_insert
  ON public.catalog_highlights
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
    AND (
      product_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = catalog_highlights.product_id
          AND p.catalog_id = catalog_highlights.catalog_id
      )
    )
  );

DROP POLICY IF EXISTS catalog_highlights_owner_update ON public.catalog_highlights;
CREATE POLICY catalog_highlights_owner_update
  ON public.catalog_highlights
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
    AND (
      product_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = catalog_highlights.product_id
          AND p.catalog_id = catalog_highlights.catalog_id
      )
    )
  );

DROP POLICY IF EXISTS catalog_highlights_owner_delete ON public.catalog_highlights;
CREATE POLICY catalog_highlights_owner_delete
  ON public.catalog_highlights
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  );

GRANT SELECT ON public.catalog_highlights TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.catalog_highlights TO authenticated;
GRANT ALL ON public.catalog_highlights TO service_role;

-- Mantém todas as colunas públicas atuais e acrescenta as novas ao final.
CREATE OR REPLACE VIEW public.catalogs_public AS
SELECT
  id,
  user_id,
  slug,
  store_name,
  logo_url,
  cover_url,
  whatsapp,
  primary_color,
  accent_color,
  background_color,
  store_font,
  logo_size,
  logo_position,
  cart_style,
  banner_enabled,
  banner_autoplay,
  banner_interval,
  banner_indicators,
  whatsapp_button_color,
  payment_methods,
  store_description,
  instagram_url,
  owner_photo_url,
  owner_name,
  owner_bio,
  owner_hours,
  delivery_methods,
  shipping_origin_zip,
  created_at,
  updated_at,
  currency,
  share_image_url,
  whatsapp_button_position_x,
  whatsapp_button_position_y,
  category_filter_order,
  storefront_start_page
FROM public.catalogs;

GRANT SELECT ON public.catalogs_public TO anon, authenticated;
NOTIFY pgrst, 'reload schema';

COMMIT;
