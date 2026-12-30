-- One site, with separate working and published copies of the introduction and links.
CREATE TABLE IF NOT EXISTS public.reader_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  draft jsonb NOT NULL CHECK (jsonb_typeof(draft) = 'object'),
  published jsonb CHECK (jsonb_typeof(published) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reader_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reader_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.reader_settings TO authenticated;
DROP POLICY IF EXISTS "Only admins manage reader settings" ON public.reader_settings;
CREATE POLICY "Only admins manage reader settings"
  ON public.reader_settings FOR ALL TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

CREATE OR REPLACE FUNCTION public.read_published_settings()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT settings.published FROM public.reader_settings AS settings WHERE settings.id;
$$;
REVOKE ALL ON FUNCTION public.read_published_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_published_settings() TO anon, authenticated;
