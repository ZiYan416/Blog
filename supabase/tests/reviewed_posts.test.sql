BEGIN;
SELECT plan(4);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-a000-000000f00101', 'writer@example.invalid'),
  ('00000000-0000-4000-a000-000000f00102', 'subscriber@example.invalid');
UPDATE public.profiles SET is_admin = true WHERE id = '00000000-0000-4000-a000-000000f00101';
INSERT INTO public.posts (id, title, slug, content, author_id, published, updated_at)
  VALUES ('00000000-0000-4000-a000-000000f00401', 'original', 'review-sample', 'original',
    '00000000-0000-4000-a000-000000f00101', true, '2020-01-01T00:00:00Z');

SET LOCAL ROLE anon;
DO $$
BEGIN
  ASSERT public.increment_post_view('review-sample') = 1;
  ASSERT (SELECT updated_at FROM public.posts WHERE slug = 'review-sample') = '2020-01-01T00:00:00Z';
  ASSERT NOT has_function_privilege('anon',
    'public.update_reviewed_post(uuid,timestamptz,text,text,text,text,text,text,text[],text[],text,boolean)', 'EXECUTE');
END; $$;
SELECT pass('reading leaves the reviewed version intact and cannot authorize a write');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000f00102';
DO $$
BEGIN
  PERFORM public.update_reviewed_post('00000000-0000-4000-a000-000000f00401', '2020-01-01T00:00:00Z',
    'review-sample', 'new', 'review-sample', 'new', NULL, NULL, '{}', '{}', NULL, true);
  RAISE EXCEPTION 'unexpected visitor write';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END; $$;
SELECT pass('only an administrator can update an article');

SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000f00101';
DO $$
DECLARE
  article public.posts%ROWTYPE;
BEGIN
  SELECT * INTO STRICT article FROM public.update_reviewed_post(
    '00000000-0000-4000-a000-000000f00401', '2020-01-01T00:00:00Z', 'review-sample',
    'new', 'review-sample', 'reviewed', NULL, NULL, ARRAY['Review'], ARRAY['review'], NULL, true);
  ASSERT article.content = 'reviewed' AND article.view_count = 1 AND article.published;
  ASSERT article.updated_at > '2020-01-01T00:00:00Z';
  ASSERT (SELECT COUNT(*) FROM public.post_tags WHERE post_id = article.id) = 1;
END; $$;
SELECT pass('a matching post, slug and timestamp update the article and tags together');

DO $$
BEGIN
  BEGIN
    PERFORM public.update_reviewed_post('00000000-0000-4000-a000-000000f00401', '2020-01-01T00:00:00Z',
      'review-sample', 'stale', 'review-sample', 'stale', NULL, NULL, '{}', '{}', NULL, false);
    RAISE EXCEPTION 'unexpected stale write';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  ASSERT (SELECT published AND content = 'reviewed' FROM public.posts WHERE slug = 'review-sample');
  ASSERT (SELECT COUNT(*) FROM public.post_tags WHERE post_id = '00000000-0000-4000-a000-000000f00401') = 1;
END; $$;
SELECT pass('a stale withdrawal cannot change the article or remove its tags');

SELECT * FROM finish();
ROLLBACK;
