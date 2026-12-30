BEGIN;
SELECT plan(4);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-a000-000000f80101', 'owner@example.invalid'),
  ('00000000-0000-4000-a000-000000f80102', 'member@example.invalid');
UPDATE public.profiles SET is_admin = true WHERE id = '00000000-0000-4000-a000-000000f80101';
INSERT INTO public.posts (public_id, title, slug, content, author_id, published, updated_at, view_count)
  OVERRIDING SYSTEM VALUE VALUES
  (2048000001, 'live', 'reader-activity', 'body', '00000000-0000-4000-a000-000000f80101', true, '2020-01-01Z', 18),
  (2048000002, 'draft', 'reader-draft', 'hidden', '00000000-0000-4000-a000-000000f80101', false, '2020-01-01Z', 0);

INSERT INTO public.reader_daily (day, page, counts) VALUES
  ((now() AT TIME ZONE 'Asia/Shanghai')::date - 1, '/post/2048000001', '{"pages":1,"reads":1}');

SET LOCAL ROLE service_role;
DO $$
DECLARE
  today DATE := (now() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
  ASSERT NOT EXISTS (SELECT * FROM public.record_reader_activity('/post/2048000002', '{pages,reads}', NULL));
  ASSERT NOT EXISTS (SELECT * FROM public.record_reader_activity('/tag/does-not-exist', '{pages}', NULL));
  ASSERT (SELECT total FROM public.record_reader_activity('/post/2048000001', '{pages,reads,lang.zh,source.direct,device.phone}', NULL)) = 19;
  ASSERT (SELECT total FROM public.record_reader_activity('/post/2048000001', '{pages,lang.ja,source.internal,device.phone}', NULL)) = 19;
  ASSERT EXISTS (SELECT 1 FROM public.record_reader_activity('/post/2048000001', '{finishes}', today));
  ASSERT NOT EXISTS (SELECT 1 FROM public.record_reader_activity('/post/2048000001', '{finishes}', today));
  ASSERT (SELECT day FROM public.record_reader_activity('/post/2048000001', '{finishes}', today - 1)) = today - 1;
  ASSERT NOT EXISTS (SELECT 1 FROM public.record_reader_activity('/post/2048000001', '{finishes}', today - 1));
  ASSERT NOT EXISTS (SELECT 1 FROM public.record_reader_activity('/post/2048000001', '{finishes}', today - 2));
END;
$$;
SELECT pass('only published content counts and completions are bounded by reads');

SET LOCAL ROLE anon;
DO $$
BEGIN
  ASSERT NOT has_function_privilege('anon', 'public.record_reader_activity(text,text[],date)', 'EXECUTE');
  ASSERT NOT has_table_privilege('anon', 'public.reader_daily', 'SELECT');
END;
$$;
SELECT pass('no raw access for anonymous visitors');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000f80102';
DO $$
BEGIN
  ASSERT NOT has_function_privilege('authenticated', 'public.record_reader_activity(text,text[],date)', 'EXECUTE');
  ASSERT NOT EXISTS (SELECT * FROM public.reader_daily);
END;
$$;
SELECT pass('signed-in readers cannot inspect or mutate traffic');

SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000f80101';
DO $$
DECLARE
  today DATE := (now() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
  ASSERT (SELECT counts FROM public.reader_daily WHERE page='/post/2048000001' AND day = today - 1) =
    '{"pages":1,"reads":1,"finishes":1}'::jsonb;
  ASSERT (SELECT counts FROM public.reader_daily WHERE page='/post/2048000001' AND day = today) =
    '{"pages":2,"reads":1,"finishes":1,"lang.zh":1,"lang.ja":1,"device.phone":2,"source.direct":1,"source.internal":1}'::jsonb;
  ASSERT (SELECT updated_at FROM public.posts WHERE public_id=2048000001) = '2020-01-01Z';
  ASSERT (SELECT view_count FROM public.posts WHERE public_id=2048000002) = 0;
END;
$$;
SELECT pass('the author gets daily aggregates without a changed publication version');
SELECT * FROM finish();
ROLLBACK;
