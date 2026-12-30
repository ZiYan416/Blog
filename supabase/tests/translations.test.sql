begin;
select plan(28);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000c00001', 'translation-admin@example.invalid'),
  ('00000000-0000-4000-a000-000000c00002', 'translation-reader@example.invalid');
update public.profiles set is_admin = true where id = '00000000-0000-4000-a000-000000c00001';
insert into public.posts (id, title, content, slug, published, translation_revision)
values ('00000000-0000-4000-a000-000000c00003', '原文', '正文', 'translation-test-only', true, 99);

select ok(not has_table_privilege('anon', 'public.post_translation_drafts', 'SELECT'),
  'anonymous users cannot query draft rows');
select ok(not has_table_privilege('authenticated', 'public.post_translations', 'INSERT'),
  'authenticated users cannot bypass publication checks');
select ok(not has_function_privilege('anon',
  'public.publish_post_translation(uuid,text,integer,timestamptz)', 'EXECUTE'),
  'anonymous users cannot call the publication RPC');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000c00001';
update public.posts set title = title, view_count = view_count + 1, featured = true
where slug = 'translation-test-only';
select is((select translation_revision from public.posts where slug = 'translation-test-only'), 1,
  'the initial revision is one and unrelated updates do not invalidate translations');
select throws_ok($$update public.posts set translation_revision = 42 where slug = 'translation-test-only'$$,
  '42501', 'Translation revision is managed by the database', 'admins cannot force a revision');

select lives_ok($$select public.save_post_translation_draft(
  '00000000-0000-4000-a000-000000c00003', 'ja', 1, '日本語', '', E' \n', null)$$,
  'unfinished drafts may be saved');
select throws_ok($$select public.publish_post_translation(post_id, locale, source_revision, updated_at)
  from public.post_translation_drafts where post_id = '00000000-0000-4000-a000-000000c00003' and locale = 'ja'$$,
  'PT422', 'Title and content are required', 'blank text cannot be published');
select lives_ok($$select public.save_post_translation_draft(
  '00000000-0000-4000-a000-000000c00003', 'en', 1, 'Title', '', 'First', null)$$,
  'independent English and Japanese drafts are supported');
select throws_ok($$select public.save_post_translation_draft(
  '00000000-0000-4000-a000-000000c00003', 'en', 1, 'Overwrite', '', 'Second', null)$$,
  'PT409', 'Draft changed', 'a second editor cannot overwrite an existing draft blindly');
select lives_ok($$select public.publish_post_translation(post_id, locale, source_revision, updated_at)
  from public.post_translation_drafts where post_id = '00000000-0000-4000-a000-000000c00003' and locale = 'en'$$,
  'an admin can publish a complete reviewed draft');
select lives_ok($$select public.save_post_translation_draft(post_id, locale, 1, title, '', 'Second', updated_at)
  from public.post_translation_drafts where post_id = '00000000-0000-4000-a000-000000c00003' and locale = 'en'$$,
  'subsequent edits update the working copy');
select throws_ok($$select public.publish_post_translation(
  '00000000-0000-4000-a000-000000c00003', 'en', 1, '2000-01-01T00:00:00Z')$$,
  'PT409', 'Draft changed or outdated', 'a stale review cannot publish newer edits');

set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000c00002';
select is((select count(*) from public.post_translation_drafts), 0::bigint,
  'non-admin users cannot read drafts');
select throws_ok($$select public.save_post_translation_draft(
  '00000000-0000-4000-a000-000000c00003', 'en', 1, 'Title', '', 'Body', null)$$,
  '42501', 'Administrator access required', 'non-admin users cannot edit drafts');
select throws_ok($$select public.publish_post_translation(
  '00000000-0000-4000-a000-000000c00003', 'en', 1, now())$$,
  '42501', 'Administrator access required', 'non-admin users cannot publish');
select throws_ok($$select public.withdraw_post_translation(
  '00000000-0000-4000-a000-000000c00003', 'en', now())$$,
  '42501', 'Administrator access required', 'non-admin users cannot withdraw');

set local role anon;
select is((select content from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000c00003'), 'First',
  'anonymous readers see the released version while a new draft is in progress');
set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000c00001';
update public.posts set published = false where slug = 'translation-test-only';
select throws_ok($$select public.publish_post_translation(post_id, locale, source_revision, updated_at)
  from public.post_translation_drafts where post_id = '00000000-0000-4000-a000-000000c00003' and locale = 'en'$$,
  'PT409', 'Source changed or unpublished', 'publication requires a public source');
set local role anon;
select is((select count(*) from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000c00003'), 0::bigint,
  'unpublishing the source hides the translation');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000c00001';
update public.posts set published = true, title = '标题已改' where slug = 'translation-test-only';
update public.posts set content = '正文已改' where slug = 'translation-test-only';
update public.posts set excerpt = '摘要已改' where slug = 'translation-test-only';
select is((select translation_revision from public.posts where slug = 'translation-test-only'), 4,
  'title, content and excerpt changes each increment the revision');
select throws_ok($$select public.save_post_translation_draft(post_id, locale, 1, title, '', 'Bad', updated_at)
  from public.post_translation_drafts where post_id = '00000000-0000-4000-a000-000000c00003' and locale = 'en'$$,
  'PT409', 'Source revision changed', 'a stale editor cannot silently save against a new source');
select throws_ok($$select public.publish_post_translation(post_id, locale, 4, updated_at)
  from public.post_translation_drafts where post_id = '00000000-0000-4000-a000-000000c00003' and locale = 'en'$$,
  'PT409', 'Draft changed or outdated', 'an outdated draft cannot be relabeled during publication');
select is((select count(*) from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000c00003'), 1::bigint,
  'admins can inspect the obsolete version');
set local role anon;
select is((select count(*) from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000c00003'), 0::bigint,
  'an outdated translation stays hidden even when the source is public');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000c00001';
select throws_ok($$select public.withdraw_post_translation(
  '00000000-0000-4000-a000-000000c00003', 'en', '2000-01-01T00:00:00Z')$$,
  'PT409', 'Published translation changed', 'withdrawal checks the reviewed version');
select lives_ok($$select public.withdraw_post_translation(post_id, locale, updated_at)
  from public.post_translations where post_id = '00000000-0000-4000-a000-000000c00003' and locale = 'en'$$,
  'an admin may withdraw the release');
select is((select count(*) from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000c00003'), 0::bigint, 'the release was removed');
select is((select count(*) from public.post_translation_drafts
  where post_id = '00000000-0000-4000-a000-000000c00003'), 2::bigint, 'withdrawal retains editable drafts');

select * from finish();
rollback;
