-- Persiste a ordem dos filtros fixos e das categorias personalizadas da vitrine.
BEGIN;

ALTER TABLE public.catalogs
  ADD COLUMN IF NOT EXISTS category_filter_order jsonb;

ALTER TABLE public.catalogs
  DROP CONSTRAINT IF EXISTS catalogs_category_filter_order_is_array;

ALTER TABLE public.catalogs
  ADD CONSTRAINT catalogs_category_filter_order_is_array
  CHECK (
    category_filter_order IS NULL
    OR CASE
      WHEN jsonb_typeof(category_filter_order) = 'array'
        THEN jsonb_array_length(category_filter_order) <= 200
      ELSE false
    END
  );

-- Acrescenta apenas no fim, preservando a ordem e o contrato público atual.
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
  category_filter_order
FROM public.catalogs;

GRANT SELECT ON public.catalogs_public TO anon, authenticated;
NOTIFY pgrst, 'reload schema';

COMMIT;
