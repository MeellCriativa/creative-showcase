-- Cupons passam a pertencer a produtos individuais.
BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS coupon_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS coupon_code text,
  ADD COLUMN IF NOT EXISTS coupon_discount_percent smallint;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_coupon_code_format,
  DROP CONSTRAINT IF EXISTS products_coupon_discount_percent_range,
  DROP CONSTRAINT IF EXISTS products_active_coupon_complete;

ALTER TABLE public.products
  ADD CONSTRAINT products_coupon_code_format
    CHECK (coupon_code IS NULL OR coupon_code ~ '^[A-Z0-9_-]{3,32}$'),
  ADD CONSTRAINT products_coupon_discount_percent_range
    CHECK (coupon_discount_percent IS NULL OR coupon_discount_percent BETWEEN 1 AND 90),
  ADD CONSTRAINT products_active_coupon_complete
    CHECK (
      NOT coupon_active
      OR (
        coupon_code IS NOT NULL
        AND coupon_discount_percent IS NOT NULL
      )
    );

CREATE INDEX IF NOT EXISTS products_catalog_active_coupon_idx
  ON public.products (catalog_id, upper(coupon_code))
  WHERE coupon_active = true;

NOTIFY pgrst, 'reload schema';
COMMIT;
