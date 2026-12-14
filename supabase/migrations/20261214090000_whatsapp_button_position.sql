-- Posição responsiva e independente do botão de WhatsApp por vitrine.
-- Coordenadas normalizadas (0..1), limitadas no cliente à área visível.
begin;

alter table public.catalogs
  add column if not exists whatsapp_button_position_x double precision,
  add column if not exists whatsapp_button_position_y double precision;

alter table public.catalogs
  drop constraint if exists catalogs_whatsapp_button_position_x_range,
  drop constraint if exists catalogs_whatsapp_button_position_y_range;

alter table public.catalogs
  add constraint catalogs_whatsapp_button_position_x_range
    check (whatsapp_button_position_x is null or whatsapp_button_position_x between 0 and 1),
  add constraint catalogs_whatsapp_button_position_y_range
    check (whatsapp_button_position_y is null or whatsapp_button_position_y between 0 and 1);

-- Mantém a lista pública existente e acrescenta somente coordenadas visuais
-- não sensíveis ao final da view, compatível com CREATE OR REPLACE VIEW.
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
  share_image_url,
  whatsapp_button_position_x,
  whatsapp_button_position_y
from public.catalogs;

grant select on public.catalogs_public to anon, authenticated;
notify pgrst, 'reload schema';

commit;
