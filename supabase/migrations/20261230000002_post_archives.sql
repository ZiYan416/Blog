-- Archiving only changes where a published post is listed. Keep its URL, revision and comments.
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.update_tag_counts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  affected_tag_id UUID;
BEGIN
  affected_tag_id := CASE
    WHEN TG_OP = 'DELETE' THEN OLD.tag_id
    ELSE NEW.tag_id
  END;

  UPDATE public.tags AS tag
  SET post_count = (
    SELECT COUNT(*)::INTEGER
    FROM public.post_tags AS relation
    JOIN public.posts AS post
      ON post.id = relation.post_id
    WHERE relation.tag_id = affected_tag_id
      AND post.published AND NOT post.archived
  )
  WHERE tag.id = affected_tag_id;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.update_tag_counts()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_post_tags_change ON public.post_tags;
CREATE TRIGGER on_post_tags_change
  AFTER INSERT OR DELETE ON public.post_tags
  FOR EACH ROW
  EXECUTE FUNCTION public.update_tag_counts();

CREATE OR REPLACE FUNCTION public.update_tag_counts_on_post_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.published IS DISTINCT FROM NEW.published OR OLD.archived IS DISTINCT FROM NEW.archived THEN
    UPDATE public.tags AS tag
    SET post_count = (
      SELECT COUNT(*)::INTEGER
      FROM public.post_tags AS relation
      JOIN public.posts AS post
        ON post.id = relation.post_id
      WHERE relation.tag_id = tag.id
        AND post.published AND NOT post.archived
    )
    WHERE EXISTS (
      SELECT 1
      FROM public.post_tags AS affected_relation
      WHERE affected_relation.post_id = NEW.id
        AND affected_relation.tag_id = tag.id
    );
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.update_tag_counts_on_post_change()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_post_publish_change_tags ON public.posts;
CREATE TRIGGER on_post_publish_change_tags
  AFTER UPDATE OF published, archived ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_tag_counts_on_post_change();

CREATE OR REPLACE FUNCTION public.set_post_archive(p_ids UUID[], p_archived BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  changed INTEGER;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator required' USING ERRCODE = '42501';
  END IF;
  IF p_archived IS NULL OR coalesce(cardinality(p_ids), 0) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid archive selection' USING ERRCODE = '22023';
  END IF;

  UPDATE public.posts SET archived = p_archived
    WHERE id = ANY(p_ids) AND published AND archived <> p_archived;
  GET DIAGNOSTICS changed = ROW_COUNT;
  -- Missing, withdrawn, duplicate or concurrently moved rows cancel the entire batch.
  IF changed <> cardinality(p_ids) THEN
    RAISE EXCEPTION 'Selection changed' USING ERRCODE = 'PT409';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_post_archive(UUID[], BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_post_archive(UUID[], BOOLEAN) TO authenticated;
