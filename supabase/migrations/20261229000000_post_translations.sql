-- Manual translations keep private working copies separate from public releases.
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS translation_revision INTEGER NOT NULL DEFAULT 1
  CHECK (translation_revision >= 1);

CREATE OR REPLACE FUNCTION public.set_post_translation_revision()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.translation_revision := 1;
  ELSIF NEW.translation_revision IS DISTINCT FROM OLD.translation_revision THEN
    RAISE EXCEPTION 'Translation revision is managed by the database' USING ERRCODE = '42501';
  ELSIF ROW(NEW.title, NEW.content, NEW.excerpt)
      IS DISTINCT FROM ROW(OLD.title, OLD.content, OLD.excerpt) THEN
    NEW.translation_revision := OLD.translation_revision + 1;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_post_translation_revision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS set_post_translation_revision ON public.posts;
CREATE TRIGGER set_post_translation_revision
  BEFORE INSERT OR UPDATE OF title, content, excerpt, translation_revision ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.set_post_translation_revision();

CREATE TABLE IF NOT EXISTS public.post_translation_drafts (
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('en', 'ja')),
  source_revision INTEGER NOT NULL CHECK (source_revision >= 1),
  title TEXT NOT NULL CHECK (char_length(title) <= 200),
  excerpt TEXT NOT NULL DEFAULT '' CHECK (char_length(excerpt) <= 500),
  content TEXT NOT NULL CHECK (char_length(content) <= 2000000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (post_id, locale)
);

CREATE TABLE IF NOT EXISTS public.post_translations (
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('en', 'ja')),
  source_revision INTEGER NOT NULL CHECK (source_revision >= 1),
  title TEXT NOT NULL CHECK (char_length(title) <= 200 AND title ~ '[^[:space:]]'),
  excerpt TEXT NOT NULL DEFAULT '' CHECK (char_length(excerpt) <= 500),
  content TEXT NOT NULL CHECK (char_length(content) <= 2000000 AND content ~ '[^[:space:]]'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (post_id, locale)
);

ALTER TABLE public.post_translation_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_translations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.post_translation_drafts, public.post_translations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.post_translation_drafts TO authenticated;
GRANT SELECT ON public.post_translations TO anon, authenticated;
GRANT ALL ON public.post_translation_drafts, public.post_translations TO service_role;

DROP POLICY IF EXISTS "Admins can read translation drafts" ON public.post_translation_drafts;
CREATE POLICY "Admins can read translation drafts" ON public.post_translation_drafts
  FOR SELECT TO authenticated USING ((SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "Read current translations" ON public.post_translations;
CREATE POLICY "Read current translations" ON public.post_translations
  FOR SELECT TO anon, authenticated USING (
    EXISTS (
      SELECT 1 FROM public.posts AS source
      WHERE source.id = post_translations.post_id
        AND source.published
        AND source.translation_revision = post_translations.source_revision
    )
  );
DROP POLICY IF EXISTS "Admins can inspect outdated translations" ON public.post_translations;
CREATE POLICY "Admins can inspect outdated translations" ON public.post_translations
  FOR SELECT TO authenticated USING ((SELECT public.is_current_user_admin()));

-- Lock the source first so source edits and concurrent admin requests cannot
-- change the checked version between the comparisons and the write.
CREATE OR REPLACE FUNCTION public.save_post_translation_draft(
  p_post_id UUID, p_locale TEXT, p_source_revision INTEGER,
  p_title TEXT, p_excerpt TEXT, p_content TEXT, p_expected_updated_at TIMESTAMPTZ
)
RETURNS public.post_translation_drafts
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  revision INTEGER;
  draft public.post_translation_drafts;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  SELECT translation_revision INTO revision FROM public.posts WHERE id = p_post_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post does not exist' USING ERRCODE = 'P0002';
  END IF;
  IF revision IS DISTINCT FROM p_source_revision THEN
    RAISE EXCEPTION 'Source revision changed' USING ERRCODE = 'PT409';
  END IF;

  SELECT * INTO draft FROM public.post_translation_drafts
    WHERE post_id = p_post_id AND locale = p_locale;
  IF draft.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'Draft changed' USING ERRCODE = 'PT409';
  END IF;

  INSERT INTO public.post_translation_drafts AS previous
    (post_id, locale, source_revision, title, excerpt, content)
  VALUES (p_post_id, p_locale, p_source_revision, p_title, p_excerpt, p_content)
  ON CONFLICT (post_id, locale) DO UPDATE SET
    source_revision = EXCLUDED.source_revision, title = EXCLUDED.title,
    excerpt = EXCLUDED.excerpt, content = EXCLUDED.content,
    updated_at = GREATEST(clock_timestamp(), previous.updated_at + INTERVAL '1 microsecond')
  RETURNING * INTO draft;
  RETURN draft;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_post_translation(
  p_post_id UUID, p_locale TEXT, p_source_revision INTEGER, p_expected_updated_at TIMESTAMPTZ
)
RETURNS public.post_translations
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  source RECORD;
  draft public.post_translation_drafts;
  published_translation public.post_translations;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  SELECT published, translation_revision INTO source FROM public.posts WHERE id = p_post_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post does not exist' USING ERRCODE = 'P0002';
  END IF;
  IF NOT source.published OR source.translation_revision IS DISTINCT FROM p_source_revision THEN
    RAISE EXCEPTION 'Source changed or unpublished' USING ERRCODE = 'PT409';
  END IF;
  SELECT * INTO draft FROM public.post_translation_drafts
    WHERE post_id = p_post_id AND locale = p_locale;
  IF NOT FOUND OR draft.updated_at IS DISTINCT FROM p_expected_updated_at
      OR draft.source_revision IS DISTINCT FROM source.translation_revision THEN
    RAISE EXCEPTION 'Draft changed or outdated' USING ERRCODE = 'PT409';
  END IF;
  IF draft.title !~ '[^[:space:]]' OR draft.content !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Title and content are required' USING ERRCODE = 'PT422';
  END IF;

  INSERT INTO public.post_translations AS previous
    (post_id, locale, source_revision, title, excerpt, content)
  VALUES (draft.post_id, draft.locale, draft.source_revision, draft.title, draft.excerpt, draft.content)
  ON CONFLICT (post_id, locale) DO UPDATE SET
    source_revision = EXCLUDED.source_revision, title = EXCLUDED.title,
    excerpt = EXCLUDED.excerpt, content = EXCLUDED.content,
    updated_at = GREATEST(clock_timestamp(), previous.updated_at + INTERVAL '1 microsecond')
  RETURNING * INTO published_translation;
  RETURN published_translation;
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_post_translation(
  p_post_id UUID, p_locale TEXT, p_expected_updated_at TIMESTAMPTZ
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.post_translations
  WHERE post_id = p_post_id AND locale = p_locale AND updated_at = p_expected_updated_at;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Published translation changed' USING ERRCODE = 'PT409';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION
  public.save_post_translation_draft(UUID, TEXT, INTEGER, TEXT, TEXT, TEXT, TIMESTAMPTZ),
  public.publish_post_translation(UUID, TEXT, INTEGER, TIMESTAMPTZ),
  public.withdraw_post_translation(UUID, TEXT, TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.save_post_translation_draft(UUID, TEXT, INTEGER, TEXT, TEXT, TEXT, TIMESTAMPTZ),
  public.publish_post_translation(UUID, TEXT, INTEGER, TIMESTAMPTZ),
  public.withdraw_post_translation(UUID, TEXT, TIMESTAMPTZ)
TO authenticated;
