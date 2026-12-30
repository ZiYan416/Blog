BEGIN;
SELECT plan(5);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-9000-000000a00101', 'author@example.invalid'),
  ('00000000-0000-4000-9000-000000a00102', 'visitor@example.invalid');
UPDATE public.profiles SET is_admin = true WHERE id = '00000000-0000-4000-9000-000000a00101';
INSERT INTO public.posts (id, title, slug, content, published, view_count, cover_image, updated_at)
  SELECT ('00000000-0000-4000-9000-000000a0020'||n)::uuid, 'post '||n, 'archive-'||n, 'body', n < 3,
    17, '/cover.jpg', '2020-01-01T00:00:00Z' FROM generate_series(1,3) AS n;
INSERT INTO public.tags (name, slug) VALUES ('History', 'history');
INSERT INTO public.post_tags (post_id, tag_id)
  SELECT p.id, t.id FROM public.posts p CROSS JOIN public.tags t WHERE p.slug LIKE 'archive-%' AND t.slug = 'history';
INSERT INTO public.comments (user_id, post_id, content, approved)
  VALUES ('00000000-0000-4000-9000-000000a00102', '00000000-0000-4000-9000-000000a00201', 'reply', true);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-9000-000000a00102';
DO $$
BEGIN
  ASSERT NOT has_function_privilege('anon', 'public.set_post_archive(uuid[],boolean)', 'EXECUTE');
  PERFORM public.set_post_archive(ARRAY['00000000-0000-4000-9000-000000a00201']::uuid[], true);
  RAISE EXCEPTION 'Unexpected visitor archive';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END; $$;
SELECT pass('only the owner can archive published posts');

SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-9000-000000a00101';
DO $$
BEGIN
  BEGIN
    PERFORM public.set_post_archive(ARRAY['00000000-0000-4000-9000-000000a00201','00000000-0000-4000-9000-000000a00203']::uuid[], true);
    RAISE EXCEPTION 'Unexpected partial archive';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  ASSERT NOT EXISTS (SELECT FROM public.posts WHERE archived);
  ASSERT (SELECT post_count = 2 FROM public.tags WHERE slug = 'history');
END; $$;
SELECT pass('including a draft cancels the whole batch');

DO $$
BEGIN
  PERFORM public.set_post_archive(ARRAY['00000000-0000-4000-9000-000000a00201','00000000-0000-4000-9000-000000a00202']::uuid[], true);
  ASSERT (SELECT post_count = 0 FROM public.tags WHERE slug = 'history');
END; $$;
SELECT pass('archiving the last visible articles updates the tag count');

SET LOCAL ROLE anon;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.posts WHERE archived AND published AND updated_at = '2020-01-01T00:00:00Z'
    AND content = 'body' AND cover_image = '/cover.jpg' AND view_count = 17) = 2;
  ASSERT EXISTS (SELECT FROM public.comments WHERE post_id = '00000000-0000-4000-9000-000000a00201' AND content = 'reply');
  ASSERT public.increment_post_view('archive-1') = 18;
  ASSERT NOT EXISTS (SELECT FROM public.posts WHERE slug = 'archive-3');
END; $$;
SELECT pass('archived permalinks remain public with replies, media, views and revision intact');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-9000-000000a00101';
DO $$
BEGIN
  PERFORM public.set_post_archive(ARRAY['00000000-0000-4000-9000-000000a00201']::uuid[], false);
  ASSERT (SELECT post_count = 1 FROM public.tags WHERE slug = 'history');
  BEGIN
    PERFORM public.set_post_archive(ARRAY['00000000-0000-4000-9000-000000a00201','00000000-0000-4000-9000-000000a00202']::uuid[], false);
    RAISE EXCEPTION 'Unexpected stale restore';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  ASSERT (SELECT archived FROM public.posts WHERE slug = 'archive-2');
  PERFORM public.set_post_archive(ARRAY['00000000-0000-4000-9000-000000a00202']::uuid[], false);
  ASSERT (SELECT post_count = 2 FROM public.tags WHERE slug = 'history');
END; $$;
SELECT pass('restore supports single posts and rejects stale selections');

SELECT * FROM finish();
ROLLBACK;
