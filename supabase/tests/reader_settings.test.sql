BEGIN;
SELECT plan(3);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-a000-000000e00101', 'settings-admin@example.invalid'),
  ('00000000-0000-4000-a000-000000e00102', 'settings-visitor@example.invalid');
UPDATE public.profiles SET is_admin = true WHERE id = '00000000-0000-4000-a000-000000e00101';

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000e00101';
INSERT INTO public.reader_settings (draft) VALUES ('{"zh":{"greeting":"draft"}}')
  ON CONFLICT (id) DO UPDATE SET draft = EXCLUDED.draft, published = NULL;

SET LOCAL ROLE anon;
DO $$
BEGIN
  ASSERT NOT has_table_privilege('anon', 'public.reader_settings', 'SELECT');
  ASSERT public.read_published_settings() IS NULL;
END;
$$;
SELECT pass('anonymous builds cannot access the first draft');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000e00102';
DO $$
BEGIN
  ASSERT NOT EXISTS (SELECT FROM public.reader_settings);
  UPDATE public.reader_settings SET published = draft WHERE id;
  ASSERT NOT FOUND;
  ASSERT public.read_published_settings() IS NULL;
END;
$$;
SELECT pass('a signed-in visitor cannot see or publish the draft');

SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000e00101';
UPDATE public.reader_settings SET published = draft;
UPDATE public.reader_settings SET draft = '{"zh":{"greeting":"private revision"}}';
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM public.reader_settings) = 1;
  ASSERT (SELECT draft #>> '{zh,greeting}' FROM public.reader_settings) = 'private revision';
  BEGIN
    INSERT INTO public.reader_settings (id, draft) VALUES (false, '{}');
    RAISE EXCEPTION 'unexpected second settings row';
  EXCEPTION WHEN check_violation THEN NULL; END;
END; $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  ASSERT (public.read_published_settings() #>> '{zh,greeting}') = 'draft';
END; $$;
SELECT pass('a single site can be revised without changing the public snapshot');

SELECT * FROM finish();
ROLLBACK;
