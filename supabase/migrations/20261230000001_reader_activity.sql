-- Daily counters only. The server maps reader events to fixed keys before calling this function.
CREATE TABLE IF NOT EXISTS public.reader_daily (
  day DATE NOT NULL,
  page TEXT NOT NULL,
  counts JSONB NOT NULL,
  PRIMARY KEY (day, page)
);

ALTER TABLE public.reader_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reader_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.reader_daily TO authenticated;
DROP POLICY IF EXISTS "reader_daily_admin" ON public.reader_daily;
CREATE POLICY "reader_daily_admin" ON public.reader_daily FOR SELECT TO authenticated
  USING ((SELECT public.is_current_user_admin()));

CREATE OR REPLACE FUNCTION public.record_reader_activity(
  p_page TEXT, p_keys TEXT[], p_read_day DATE
)
RETURNS TABLE (total INTEGER, day DATE)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  today CONSTANT DATE := (now() AT TIME ZONE 'Asia/Shanghai')::date;
  target INTEGER;
  cumulative INTEGER;
BEGIN
  IF p_page ~ '^/post/[0-9]+$' THEN
    target := substr(p_page, 7)::integer;
    IF 'reads' = ANY(p_keys) THEN
      UPDATE public.posts AS p SET view_count = p.view_count + 1
        WHERE p.public_id = target AND p.published
        RETURNING p.view_count INTO cumulative;
    ELSE
      SELECT p.view_count INTO cumulative FROM public.posts AS p
        WHERE p.public_id = target AND p.published;
    END IF;
    IF NOT FOUND THEN RETURN; END IF;
  ELSIF p_page LIKE '/tag/_%' AND NOT EXISTS (
    SELECT 1 FROM public.tags AS t JOIN public.post_tags AS pt ON pt.tag_id = t.id
      JOIN public.posts AS p ON p.id = pt.post_id
      WHERE t.slug = substr(p_page, 6) AND p.published
  ) THEN
    RETURN;
  END IF;

  IF p_read_day IS NOT NULL THEN
    -- A tab may cross midnight. Apply a finish to its original day without storing a session ID.
    IF p_read_day NOT IN (today, today - 1) THEN RETURN; END IF;
    UPDATE public.reader_daily AS d
      SET counts = d.counts || jsonb_build_object('finishes', coalesce((d.counts->>'finishes')::integer, 0) + 1)
      WHERE d.day = p_read_day AND d.page = p_page
        AND (d.counts->>'reads')::integer > coalesce((d.counts->>'finishes')::integer, 0);
    IF NOT FOUND THEN RETURN; END IF;
  ELSE
    INSERT INTO public.reader_daily AS d(day, page, counts)
      VALUES (today, p_page, (SELECT jsonb_object_agg(k, 1) FROM unnest(p_keys) AS k))
      ON CONFLICT ON CONSTRAINT reader_daily_pkey DO UPDATE
      SET counts = d.counts || (SELECT jsonb_object_agg(k, coalesce((d.counts->>k)::integer, 0) + 1)
        FROM unnest(p_keys) AS k);
  END IF;
  RETURN QUERY SELECT cumulative, coalesce(p_read_day, today);
END;
$$;
REVOKE ALL ON FUNCTION public.record_reader_activity(TEXT, TEXT[], DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_reader_activity(TEXT, TEXT[], DATE) TO service_role;
