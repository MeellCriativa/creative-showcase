-- Datas comemorativas e lembretes personalizados, isolados por catálogo.
BEGIN;

CREATE TABLE IF NOT EXISTS public.catalog_date_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_id uuid NOT NULL REFERENCES public.catalogs(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 80),
  event_date date NOT NULL,
  repeat_yearly boolean NOT NULL DEFAULT true,
  remind_days_before smallint NOT NULL DEFAULT 7
    CHECK (remind_days_before BETWEEN 0 AND 365),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS catalog_date_reminders_catalog_date_idx
  ON public.catalog_date_reminders (catalog_id, event_date);

ALTER TABLE public.catalog_date_reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catalog_date_reminders_owner_select
  ON public.catalog_date_reminders;
CREATE POLICY catalog_date_reminders_owner_select
  ON public.catalog_date_reminders
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS catalog_date_reminders_owner_insert
  ON public.catalog_date_reminders;
CREATE POLICY catalog_date_reminders_owner_insert
  ON public.catalog_date_reminders
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS catalog_date_reminders_owner_update
  ON public.catalog_date_reminders;
CREATE POLICY catalog_date_reminders_owner_update
  ON public.catalog_date_reminders
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS catalog_date_reminders_owner_delete
  ON public.catalog_date_reminders;
CREATE POLICY catalog_date_reminders_owner_delete
  ON public.catalog_date_reminders
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.catalogs c
      WHERE c.id = catalog_id AND c.user_id = auth.uid()
    )
  );

REVOKE ALL ON public.catalog_date_reminders FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.catalog_date_reminders TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
