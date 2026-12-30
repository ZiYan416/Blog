-- Existing releases are reviewed copies. A manual publication always takes precedence.
ALTER TABLE public.post_translations
  ADD COLUMN IF NOT EXISTS is_machine BOOLEAN NOT NULL DEFAULT false;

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
  IF source.published IS NOT TRUE OR source.translation_revision IS DISTINCT FROM p_source_revision THEN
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
    excerpt = EXCLUDED.excerpt, content = EXCLUDED.content, is_machine = false,
    updated_at = GREATEST(clock_timestamp(), previous.updated_at + INTERVAL '1 microsecond')
  RETURNING * INTO published_translation;
  RETURN published_translation;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_machine_translation(
  p_post_id UUID, p_locale TEXT, p_source_revision INTEGER,
  p_title TEXT, p_excerpt TEXT, p_content TEXT, p_expected_updated_at TIMESTAMPTZ
)
RETURNS public.post_translations
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  source RECORD;
  published_translation public.post_translations;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  SELECT published, translation_revision INTO source FROM public.posts WHERE id = p_post_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post does not exist' USING ERRCODE = 'P0002';
  END IF;
  IF source.published IS NOT TRUE OR source.translation_revision IS DISTINCT FROM p_source_revision THEN
    RAISE EXCEPTION 'Source changed or unpublished' USING ERRCODE = 'PT409';
  END IF;

  -- An update must never recreate a release withdrawn while translation was in progress.
  IF p_expected_updated_at IS NULL THEN
    INSERT INTO public.post_translations
      (post_id, locale, source_revision, title, excerpt, content, is_machine)
    VALUES (p_post_id, p_locale, p_source_revision, p_title, p_excerpt, p_content, true)
    ON CONFLICT (post_id, locale) DO NOTHING
    RETURNING * INTO published_translation;
  ELSE
    UPDATE public.post_translations
    SET title = p_title, excerpt = p_excerpt, content = p_content, source_revision = p_source_revision,
        updated_at = GREATEST(clock_timestamp(), updated_at + INTERVAL '1 microsecond')
    WHERE post_id = p_post_id AND locale = p_locale AND updated_at = p_expected_updated_at
      AND is_machine AND source_revision < p_source_revision
    RETURNING * INTO published_translation;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Published translation changed' USING ERRCODE = 'PT409';
  END IF;
  RETURN published_translation;
END;
$$;

REVOKE ALL ON FUNCTION
  public.publish_machine_translation(UUID, TEXT, INTEGER, TEXT, TEXT, TEXT, TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.publish_machine_translation(UUID, TEXT, INTEGER, TEXT, TEXT, TEXT, TIMESTAMPTZ)
TO authenticated;
