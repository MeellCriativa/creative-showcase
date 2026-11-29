-- Miniatura de compartilhamento (Open Graph) por loja.
-- A capa continua sendo a imagem exibida na vitrine; este campo é exclusivo
-- do preview mostrado ao compartilhar o link no WhatsApp, Instagram, etc.
alter table public.catalogs
  add column if not exists share_image_url text;

create or replace view public.catalogs_public as
select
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
  share_image_url
from public.catalogs;
