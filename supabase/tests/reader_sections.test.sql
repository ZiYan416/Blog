BEGIN;
SELECT plan(4);

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-a000-000000e00001', 'sections-admin@example.invalid'),
  ('00000000-0000-4000-a000-000000e00002', 'sections-visitor@example.invalid');
UPDATE public.profiles SET is_admin = true WHERE id = '00000000-0000-4000-a000-000000e00001';
INSERT INTO public.posts (id, title, content, slug, published)
VALUES ('00000000-0000-4000-a000-000000e00003', '文章', '正文', 'reader-sections-test-only', true);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000e00001';
INSERT INTO public.reader_sections (id, draft, published, published_at)
VALUES ('00000000-0000-4000-a000-000000e00004', '{"kind":"notes","text":"draft"}', '{"kind":"notes","text":"public"}', now());
INSERT INTO public.reader_sections (id, draft) VALUES
  ('00000000-0000-4000-a000-000000e00005', '{"kind":"friends","title":"private"}');
INSERT INTO public.comments (id, user_id, post_id, approved, content)
VALUES ('00000000-0000-4000-a000-000000e00006', auth.uid(), '00000000-0000-4000-a000-000000e00003', true, 'article');

SET LOCAL ROLE anon;
DO $$
BEGIN
  ASSERT NOT has_table_privilege('anon', 'public.reader_sections', 'SELECT');
  ASSERT (SELECT content->>'text' FROM public.list_published_sections()
          WHERE id = '00000000-0000-4000-a000-000000e00004') = 'public';
  ASSERT NOT EXISTS (SELECT FROM public.list_published_sections() WHERE id = '00000000-0000-4000-a000-000000e00005');
END;
$$;
SELECT pass('only the published snapshot is returned to readers');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000e00002';
DO $$
BEGIN
  ASSERT NOT EXISTS (SELECT FROM public.reader_sections);
  BEGIN
    INSERT INTO public.reader_sections (draft) VALUES ('{"kind":"notes"}');
    RAISE EXCEPTION 'unexpected visitor write';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.comments (user_id, content, is_guestbook, approved) VALUES (auth.uid(), 'bypass', true, true);
    RAISE EXCEPTION 'unexpected visitor approval';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.comments (user_id, content) VALUES (auth.uid(), 'no target');
    RAISE EXCEPTION 'unexpected missing target';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.comments (user_id, content, is_guestbook, parent_id)
    VALUES (auth.uid(), 'wrong target', true, '00000000-0000-4000-a000-000000e00006');
    RAISE EXCEPTION 'unexpected cross-thread reply';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;
INSERT INTO public.comments (id, user_id, content, is_guestbook)
VALUES ('00000000-0000-4000-a000-000000e00007', auth.uid(), 'visitor message', true);
SET LOCAL ROLE anon;
DO $$ BEGIN
  ASSERT NOT EXISTS (SELECT FROM public.comments WHERE id = '00000000-0000-4000-a000-000000e00007');
END; $$;
SELECT pass('visitors cannot publish, bypass moderation, omit a target or reply across threads');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000e00001';
UPDATE public.comments SET approved = true WHERE id = '00000000-0000-4000-a000-000000e00007';
INSERT INTO public.comments (user_id, content, is_guestbook, parent_id, approved)
VALUES (auth.uid(), 'admin reply', true, '00000000-0000-4000-a000-000000e00007', true);
SET LOCAL ROLE anon;
DO $$ BEGIN
  ASSERT (SELECT reply_count FROM public.comments WHERE id = '00000000-0000-4000-a000-000000e00007' AND is_guestbook) = 1;
  ASSERT (SELECT count(*) FROM public.comments WHERE post_id = '00000000-0000-4000-a000-000000e00003') = 1;
END; $$;
SELECT pass('a moderated guestbook conversation has its own reply count');

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000e00001';
UPDATE public.reader_sections SET published = NULL, published_at = NULL
WHERE id = '00000000-0000-4000-a000-000000e00004';
DO $$ BEGIN
  ASSERT (SELECT draft->>'text' FROM public.reader_sections WHERE id = '00000000-0000-4000-a000-000000e00004') = 'draft';
END; $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
  ASSERT NOT EXISTS (SELECT FROM public.list_published_sections() WHERE id = '00000000-0000-4000-a000-000000e00004');
END; $$;
SELECT pass('withdrawal keeps the draft and removes its public copy');
SELECT * FROM finish();
ROLLBACK;
