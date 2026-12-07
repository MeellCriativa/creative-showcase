-- Optional referral attribution on existing storefront orders.
-- No order/payment/RLS policy changes are made by this migration.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS affiliate_ref text,
  ADD COLUMN IF NOT EXISTS affiliate_click_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_affiliate_ref_format_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_affiliate_ref_format_check
      CHECK (
        affiliate_ref IS NULL
        OR affiliate_ref ~ '^[A-F0-9]{8}$'
      );
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS orders_affiliate_ref_created_at_idx
  ON public.orders (affiliate_ref, created_at DESC)
  WHERE affiliate_ref IS NOT NULL;

COMMENT ON COLUMN public.orders.affiliate_ref IS
  'Referral code captured from the official affiliate checkout link; attribution is confirmed manually in Agenda Creator Pro.';
COMMENT ON COLUMN public.orders.affiliate_click_id IS
  'Opaque affiliate redirect click UUID, used for the configured last-click attribution window.';
