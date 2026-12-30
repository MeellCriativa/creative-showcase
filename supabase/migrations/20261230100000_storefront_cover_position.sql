-- Persist the vertical focal point for each storefront cover image.
BEGIN;

ALTER TABLE public.catalogs
  ADD COLUMN IF NOT EXISTS cover_object_position text NOT NULL DEFAULT '50%';

ALTER TABLE public.catalogs
  DROP CONSTRAINT IF EXISTS catalogs_cover_object_position_check;

ALTER TABLE public.catalogs
  ADD CONSTRAINT catalogs_cover_object_position_check
  CHECK (cover_object_position ~ '^(100|[0-9]{1,2})%$');

-- Preserve all currently exposed columns and append the new visual setting.
DO $$
DECLARE
  existing_columns text;
BEGIN
  SELECT string_agg(format('%I', column_name), ', ' ORDER BY ordinal_position)
  INTO existing_columns
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'catalogs_public'
    AND column_name <> 'cover_object_position';

  IF existing_columns IS NULL THEN
    RAISE EXCEPTION 'catalogs_public must exist before adding cover_object_position';
  END IF;

  EXECUTE format(
    'CREATE OR REPLACE VIEW public.catalogs_public AS SELECT %s, cover_object_position FROM public.catalogs',
    existing_columns
  );
END
$$;

GRANT SELECT ON public.catalogs_public TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
