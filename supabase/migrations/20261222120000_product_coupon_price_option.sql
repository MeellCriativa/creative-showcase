-- Permite restringir o cupom de um produto a uma opção de preço específica.
-- NULL mantém o comportamento anterior: o cupom vale para todas as opções.
BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS coupon_price_option_id text;

NOTIFY pgrst, 'reload schema';
COMMIT;
