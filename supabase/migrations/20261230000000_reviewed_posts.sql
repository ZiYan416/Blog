-- Reading an article must not invalidate an editor's revision.
DROP TRIGGER IF EXISTS set_posts_updated_at ON public.posts;
CREATE TRIGGER set_posts_updated_at
  BEFORE UPDATE OF title, slug, excerpt, content, cover_image, published, published_at, featured, category, author_id ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Lock the reviewed version for the entire post + tags transaction.
CREATE OR REPLACE FUNCTION public.update_reviewed_post(
  p_post_id UUID, p_expected_updated_at TIMESTAMPTZ, p_current_slug TEXT,
  p_title TEXT, p_new_slug TEXT, p_content TEXT, p_excerpt TEXT, p_cover_image TEXT,
  p_tag_names TEXT[], p_tag_slugs TEXT[], p_category TEXT, p_published BOOLEAN
)
RETURNS SETOF public.posts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.posts
    WHERE id = p_post_id AND slug = p_current_slug AND updated_at = p_expected_updated_at
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Article version conflict' USING ERRCODE = 'PT409';
  END IF;

  RETURN QUERY SELECT * FROM public.update_post_with_tags(
    p_current_slug, p_title, p_new_slug, p_content, p_excerpt, p_cover_image,
    p_tag_names, p_tag_slugs, p_category, p_published
  );
END;
$$;
REVOKE ALL ON FUNCTION public.update_reviewed_post(
  UUID, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[], TEXT, BOOLEAN
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_reviewed_post(
  UUID, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[], TEXT, BOOLEAN
) TO authenticated;
