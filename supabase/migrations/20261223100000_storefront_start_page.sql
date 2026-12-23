-- Lets each catalog choose between the welcome page and the product listing.
BEGIN;

ALTER TABLE public.catalogs
  ADD COLUMN IF NOT EXISTS storefront_start_page text NOT NULL DEFAULT 'welcome';

ALTER TABLE public.catalogs
  DROP CONSTRAINT IF EXISTS catalogs_storefront_start_page_check;

ALTER TABLE public.catalogs
  ADD CONSTRAINT catalogs_storefront_start_page_check
  CHECK (storefront_start_page IN ('welcome', 'products'));

DO $$
DECLARE
  existing_columns text;
BEGIN
  SELECT string_agg(format('%I', column_name), ', ' ORDER BY ordinal_position)
  INTO existing_columns
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'catalogs_public'
    AND column_name <> 'storefront_start_page';

  IF existing_columns IS NULL THEN
    RAISE EXCEPTION 'catalogs_public must exist before adding storefront_start_page';
  END IF;

  EXECUTE format(
    'CREATE OR REPLACE VIEW public.catalogs_public AS SELECT %s, storefront_start_page FROM public.catalogs',
    existing_columns
  );
END
$$;

GRANT SELECT ON public.catalogs_public TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
