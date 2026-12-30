begin;
select plan(19);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000d00001', 'machine-admin@example.invalid'),
  ('00000000-0000-4000-a000-000000d00002', 'machine-reader@example.invalid');
update public.profiles set is_admin = true where id = '00000000-0000-4000-a000-000000d00001';
insert into public.posts (id, title, content, slug, published)
values ('00000000-0000-4000-a000-000000d00003', '原文', '正文', 'machine-test-only', false);

select ok(not has_function_privilege('anon',
  'public.publish_machine_translation(uuid,text,integer,text,text,text,timestamptz)', 'EXECUTE'),
  'anonymous users cannot call the machine publication RPC');
select ok(not has_column_privilege('authenticated', 'public.post_translations', 'is_machine', 'UPDATE'),
  'the client may not change the origin directly');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000d00002';
select throws_ok($$select public.publish_machine_translation(
  '00000000-0000-4000-a000-000000d00003', 'en', 1, 'Title', '', 'Text', null)$$,
  '42501', 'Administrator access required', 'only administrators may publish automatic translations');

set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000d00001';
select throws_ok($$select public.publish_machine_translation(
  '00000000-0000-4000-a000-000000d00003', 'en', 1, 'Title', '', 'Text', null)$$,
  'PT409', 'Source changed or unpublished', 'private sources cannot have machine releases');
update public.posts set published = true where slug = 'machine-test-only';
select lives_ok($$select public.save_post_translation_draft(
  '00000000-0000-4000-a000-000000d00003', 'en', 1, 'Reviewed', '', 'Human', null)$$,
  'an independent working copy exists before automatic publication');
select lives_ok($$select public.publish_machine_translation(
  '00000000-0000-4000-a000-000000d00003', 'en', 1, 'Title', '', 'Text', null)$$,
  'machine text may be published without consuming a draft');
select is((select content from public.post_translation_drafts
  where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'en'), 'Human',
  'machine publication leaves the human draft untouched');

set local role anon;
select is((select is_machine from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'en'), true,
  'readers see the machine label on public data');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-4000-a000-000000d00001';
select throws_ok($$select public.publish_machine_translation(
  '00000000-0000-4000-a000-000000d00003', 'en', 1, 'Title', '', 'Duplicate', null)$$,
  'PT409', 'Published translation changed', 'a competing insertion loses');
select throws_ok($$select public.publish_machine_translation(post_id, locale, 1, title, excerpt, 'Duplicate', updated_at)
  from public.post_translations where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'en'$$,
  'PT409', 'Published translation changed', 'current machine text is never regenerated in place');
select lives_ok($$select public.publish_post_translation(post_id, locale, source_revision, updated_at)
  from public.post_translation_drafts where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'en'$$,
  'reviewed publication can replace machine output');
select is((select is_machine from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'en'), false,
  'reviewed publication clears the machine label');
select lives_ok($$select public.publish_machine_translation(
  '00000000-0000-4000-a000-000000d00003', 'ja', 1, '見出し', '', '本文', null)$$,
  'languages have independent releases');

update public.posts set content = '新版' where slug = 'machine-test-only';
select throws_ok($$select public.publish_machine_translation(post_id, locale, 1, title, excerpt, 'Old', updated_at)
  from public.post_translations where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'ja'$$,
  'PT409', 'Source changed or unpublished', 'a late result cannot publish an old source revision');
select throws_ok($$select public.publish_machine_translation(post_id, locale, 2, title, excerpt, 'New', updated_at)
  from public.post_translations where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'en'$$,
  'PT409', 'Published translation changed', 'outdated human releases are protected even with the right timestamp');
select throws_ok($$select public.publish_machine_translation(
  '00000000-0000-4000-a000-000000d00003', 'ja', 2, '見出し', '', '更新', '2000-01-01T00:00:00Z')$$,
  'PT409', 'Published translation changed', 'the release timestamp must still match');
select lives_ok($$select public.publish_machine_translation(post_id, locale, 2, title, excerpt, '更新', updated_at)
  from public.post_translations where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'ja'$$,
  'a new version may replace an older machine release');
select is((select content from public.post_translations
  where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'ja' and is_machine), '更新',
  'automatic updates keep the machine label');

update public.posts set content = '再次修订' where slug = 'machine-test-only';
do $$
declare
  prior_release_at timestamptz;
begin
  select updated_at into prior_release_at from public.post_translations
    where post_id = '00000000-0000-4000-a000-000000d00003' and locale = 'ja';
  perform set_config('test.prior_release_at', prior_release_at::text, true);
  perform public.withdraw_post_translation('00000000-0000-4000-a000-000000d00003', 'ja', prior_release_at);
end;
$$;
select throws_ok($$select public.publish_machine_translation(
  '00000000-0000-4000-a000-000000d00003', 'ja', 3, '見出し', '', '更新', current_setting('test.prior_release_at')::timestamptz)$$,
  'PT409', 'Published translation changed', 'withdrawal cannot be undone by an in-flight machine update');

select * from finish();
rollback;
