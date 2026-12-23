-- Cupons são configurados e lidos pelo lojista; o checkout público consulta
-- validade exclusivamente pela Edge Function com service_role.
BEGIN;

CREATE TABLE IF NOT EXISTS public.catalog_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_id uuid NOT NULL REFERENCES public.catalogs(id) ON DELETE CASCADE,
  code text NOT NULL,
  discount_percent integer NOT NULL CHECK (discount_percent BETWEEN 1 AND 90),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT catalog_coupons_code_format CHECK (code ~ '^[A-Z0-9_-]{3,32}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS catalog_coupons_catalog_code_unique
  ON public.catalog_coupons (catalog_id, upper(trim(code)));
CREATE INDEX IF NOT EXISTS catalog_coupons_catalog_active_idx
  ON public.catalog_coupons (catalog_id, active);

ALTER TABLE public.catalog_coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.catalog_coupons FROM PUBLIC, anon;

DROP POLICY IF EXISTS catalog_coupons_owner_select ON public.catalog_coupons;
CREATE POLICY catalog_coupons_owner_select ON public.catalog_coupons
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.catalogs c
    WHERE c.id = catalog_id AND c.user_id = auth.uid()
  ));

DROP POLICY IF EXISTS catalog_coupons_owner_insert ON public.catalog_coupons;
CREATE POLICY catalog_coupons_owner_insert ON public.catalog_coupons
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.catalogs c
    WHERE c.id = catalog_id AND c.user_id = auth.uid()
  ));

DROP POLICY IF EXISTS catalog_coupons_owner_update ON public.catalog_coupons;
CREATE POLICY catalog_coupons_owner_update ON public.catalog_coupons
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.catalogs c
    WHERE c.id = catalog_id AND c.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.catalogs c
    WHERE c.id = catalog_id AND c.user_id = auth.uid()
  ));

DROP POLICY IF EXISTS catalog_coupons_owner_delete ON public.catalog_coupons;
CREATE POLICY catalog_coupons_owner_delete ON public.catalog_coupons
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.catalogs c
    WHERE c.id = catalog_id AND c.user_id = auth.uid()
  ));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.catalog_coupons TO authenticated;
GRANT ALL ON public.catalog_coupons TO service_role;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES public.catalog_coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code text,
  ADD COLUMN IF NOT EXISTS discount_amount numeric(12,3) NOT NULL DEFAULT 0
    CHECK (discount_amount >= 0);

NOTIFY pgrst, 'reload schema';
COMMIT;
