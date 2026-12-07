-- Atribuição opcional e privada da indicação no pedido.
-- Não altera políticas RLS, pedidos anteriores, pagamentos nem valores.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS affiliate_ref text,
  ADD COLUMN IF NOT EXISTS affiliate_click_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_affiliate_ref_format_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_affiliate_ref_format_check
      CHECK (affiliate_ref IS NULL OR affiliate_ref ~ '^[A-F0-9]{8}$');
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS orders_affiliate_ref_created_at_idx
  ON public.orders (affiliate_ref, created_at DESC)
  WHERE affiliate_ref IS NOT NULL;

COMMENT ON COLUMN public.orders.affiliate_ref IS
  'Referral code carried by the official checkout; Pix sale is confirmed manually in Agenda Creator Pro.';
COMMENT ON COLUMN public.orders.affiliate_click_id IS
  'Opaque redirect click UUID used for last-click attribution.';

NOTIFY pgrst, 'reload schema';
