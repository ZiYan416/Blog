-- The author can revise a draft while the existing public snapshot stays live.
CREATE TABLE IF NOT EXISTS public.reader_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft jsonb NOT NULL,
  published jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  CONSTRAINT reader_section_kind CHECK (
    jsonb_typeof(draft) = 'object' AND draft ? 'kind'
    AND (draft->>'kind') IS NOT NULL
    AND draft->>'kind' IN ('notes', 'gallery', 'friends')
  ),
  CONSTRAINT reader_section_publication CHECK (
    (published IS NULL AND published_at IS NULL)
    OR (published IS NOT NULL AND published_at IS NOT NULL
      AND jsonb_typeof(published) = 'object' AND (published->>'kind') IS NOT NULL
      AND published->>'kind' = draft->>'kind')
  )
);

ALTER TABLE public.reader_sections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reader_sections FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.reader_sections TO authenticated;
DROP POLICY IF EXISTS "Only admins manage reader sections" ON public.reader_sections;
CREATE POLICY "Only admins manage reader sections"
  ON public.reader_sections FOR ALL TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

-- Only these three fields may enter the anonymous build, never the draft.
CREATE OR REPLACE FUNCTION public.list_published_sections()
RETURNS TABLE (id uuid, content jsonb, published_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT s.id, s.published, s.published_at
  FROM public.reader_sections AS s WHERE s.published IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.list_published_sections() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_published_sections() TO anon, authenticated;

-- A guestbook thread belongs to the site, never to a placeholder post.
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS is_guestbook boolean NOT NULL DEFAULT false;
ALTER TABLE public.comments ALTER COLUMN post_id DROP NOT NULL;
ALTER TABLE public.comments DROP CONSTRAINT IF EXISTS comment_target;
ALTER TABLE public.comments ADD CONSTRAINT comment_target CHECK (is_guestbook = (post_id IS NULL));
CREATE INDEX IF NOT EXISTS guestbook_recent ON public.comments (created_at DESC, id)
  WHERE is_guestbook AND approved;

CREATE OR REPLACE FUNCTION private.is_valid_comment_parent(
  candidate_parent_id uuid,
  candidate_post_id uuid
)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.comments AS parent_comment
    WHERE parent_comment.id = candidate_parent_id
      AND parent_comment.post_id IS NOT DISTINCT FROM candidate_post_id
      AND parent_comment.approved = true
  );
$$;
REVOKE ALL ON FUNCTION private.is_valid_comment_parent(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_valid_comment_parent(uuid, uuid) TO authenticated;
