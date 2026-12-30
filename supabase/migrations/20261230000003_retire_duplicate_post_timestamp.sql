-- Some older installations also stamped updated_at on every view-count change.
DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.posts'::regclass AND tgname = 'update_posts_updated_at'
      AND tgfoid = 'public.update_updated_at_column()'::regprocedure
      AND tgtype = 19 AND tgenabled = 'O' AND NOT tgisinternal -- BEFORE UPDATE FOR EACH ROW
      AND tgattr::text = '' AND tgnargs = 0 AND tgqual IS NULL
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger t
      JOIN pg_attribute a ON a.attrelid = t.tgrelid AND a.attname = 'view_count'
      WHERE t.tgrelid = 'public.posts'::regclass AND t.tgname = 'set_posts_updated_at'
        AND t.tgfoid = 'public.update_updated_at_column()'::regprocedure
        AND t.tgtype = 19 AND t.tgenabled = 'O' AND NOT t.tgisinternal
        AND t.tgattr::text <> '' AND NOT (a.attnum = ANY(t.tgattr))
        AND t.tgnargs = 0 AND t.tgqual IS NULL
    ) THEN
      RAISE EXCEPTION 'Apply the reviewed posts migration before retiring the duplicate trigger';
    END IF;
    ALTER TABLE public.posts DISABLE TRIGGER update_posts_updated_at;
  END IF;
END;
$migration$;
