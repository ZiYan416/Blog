-- ============================================================================
-- Blog database schema (authoritative consolidated version)
-- ============================================================================
-- Consolidated on 2026-07-27 from migrations 00-06 after a live-schema,
-- application-access, RLS, grants, storage, and advisor audit.
--
-- This file is safe for a fresh Supabase project and converges the supported
-- objects on an existing project. It intentionally contains no synthetic data.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

-- ============================================================================
-- 1. Core tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  website TEXT,
  card_bg TEXT DEFAULT 'default',
  is_admin BOOLEAN NOT NULL DEFAULT false,
  last_sign_in_at TIMESTAMPTZ,
  alipay_qr TEXT,
  wechat_qr TEXT,
  enable_tipping BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS website TEXT,
  ADD COLUMN IF NOT EXISTS card_bg TEXT DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_sign_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS alipay_qr TEXT,
  ADD COLUMN IF NOT EXISTS wechat_qr TEXT,
  ADD COLUMN IF NOT EXISTS enable_tipping BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id INTEGER GENERATED ALWAYS AS IDENTITY (START WITH 100000),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  excerpt TEXT,
  cover_image TEXT,
  published BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ,
  featured BOOLEAN NOT NULL DEFAULT false,
  archived BOOLEAN NOT NULL DEFAULT false,
  view_count INTEGER NOT NULL DEFAULT 0,
  category TEXT,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS public_id INTEGER,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS content TEXT,
  ADD COLUMN IF NOT EXISTS excerpt TEXT,
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS published BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS featured BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS view_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS author_id UUID,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute
    WHERE attrelid = 'public.posts'::regclass
      AND attname = 'public_id'
      AND attidentity <> ''
      AND NOT attisdropped
  ) THEN
    WITH public_id_base AS (
      SELECT COALESCE(MAX(public_id), 99999) AS value
      FROM public.posts
    ),
    numbered_posts AS (
      SELECT
        post.id,
        (public_id_base.value + ROW_NUMBER() OVER (
          ORDER BY post.created_at, post.id
        ))::INTEGER AS public_id
      FROM public.posts AS post
      CROSS JOIN public_id_base
      WHERE post.public_id IS NULL
    )
    UPDATE public.posts AS post
    SET public_id = numbered_posts.public_id
    FROM numbered_posts
    WHERE post.id = numbered_posts.id;

    ALTER TABLE public.posts
      ALTER COLUMN public_id SET NOT NULL;

    ALTER TABLE public.posts
      ALTER COLUMN public_id ADD GENERATED ALWAYS AS IDENTITY (START WITH 100000);
  END IF;
END;
$$;

SELECT setval(
  pg_get_serial_sequence('public.posts', 'public_id'),
  COALESCE(MAX(public_id), 99999),
  true
)
FROM public.posts;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.posts'::regclass
      AND conname = 'posts_public_id_key'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT posts_public_id_key UNIQUE (public_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.posts'::regclass
      AND conname = 'posts_public_id_six_digits_check'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT posts_public_id_six_digits_check
      CHECK (public_id >= 100000);
  END IF;
END;
$$;

COMMENT ON COLUMN public.posts.public_id IS
  'Stable public article number used as the canonical URL identifier.';

UPDATE public.posts
SET published_at = created_at
WHERE published = true
  AND published_at IS NULL;

UPDATE public.posts
SET published_at = NULL
WHERE published = false
  AND published_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.post_autosaves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id UUID REFERENCES public.posts(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  slug TEXT,
  content TEXT NOT NULL DEFAULT '',
  cover_image TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  base_post_updated_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT post_autosaves_post_base_updated_at_check
    CHECK (post_id IS NULL OR base_post_updated_at IS NOT NULL),
  CONSTRAINT post_autosaves_version_check
    CHECK (version >= 1)
);

ALTER TABLE public.post_autosaves
  ADD COLUMN IF NOT EXISTS author_id UUID,
  ADD COLUMN IF NOT EXISTS post_id UUID,
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS content TEXT,
  ADD COLUMN IF NOT EXISTS cover_image TEXT,
  ADD COLUMN IF NOT EXISTS tags TEXT[],
  ADD COLUMN IF NOT EXISTS base_post_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS version BIGINT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.post_autosaves'::regclass
      AND conname = 'post_autosaves_post_base_updated_at_check'
  ) THEN
    ALTER TABLE public.post_autosaves
      ADD CONSTRAINT post_autosaves_post_base_updated_at_check
      CHECK (post_id IS NULL OR base_post_updated_at IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.post_autosaves'::regclass
      AND conname = 'post_autosaves_version_check'
  ) THEN
    ALTER TABLE public.post_autosaves
      ADD CONSTRAINT post_autosaves_version_check
      CHECK (version >= 1);
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  post_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tags
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS post_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.post_tags (
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, tag_id)
);

ALTER TABLE public.post_tags
  ADD COLUMN IF NOT EXISTS post_id UUID,
  ADD COLUMN IF NOT EXISTS tag_id UUID,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.comments(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  approved BOOLEAN NOT NULL DEFAULT false,
  reply_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS post_id UUID,
  ADD COLUMN IF NOT EXISTS user_id UUID,
  ADD COLUMN IF NOT EXISTS parent_id UUID,
  ADD COLUMN IF NOT EXISTS content TEXT,
  ADD COLUMN IF NOT EXISTS approved BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS reply_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.stats_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL UNIQUE,
  total_posts INTEGER NOT NULL DEFAULT 0,
  total_views INTEGER NOT NULL DEFAULT 0,
  total_comments INTEGER NOT NULL DEFAULT 0,
  total_users INTEGER NOT NULL DEFAULT 0,
  new_posts_today INTEGER NOT NULL DEFAULT 0,
  new_views_today INTEGER NOT NULL DEFAULT 0,
  new_comments_today INTEGER NOT NULL DEFAULT 0,
  new_users_today INTEGER NOT NULL DEFAULT 0,
  active_users_today INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.stats_snapshots
  ADD COLUMN IF NOT EXISTS date DATE,
  ADD COLUMN IF NOT EXISTS total_posts INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_views INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_comments INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_users INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS new_posts_today INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS new_views_today INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS new_comments_today INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS new_users_today INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS active_users_today INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_autosaves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stats_snapshots ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. Shared authorization helper
-- ============================================================================

-- ============================================================================
-- 1. Shared authorization helper
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT profile.is_admin
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_admin()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

-- ============================================================================
-- 2. Profiles: private table plus an intentionally narrow public projection
-- ============================================================================

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own safe profile fields" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update profiles" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can view permitted profiles"
  ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can update permitted profiles"
  ON public.profiles;

CREATE POLICY "Authenticated users can view permitted profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = id
    OR (SELECT public.is_current_user_admin())
  );

CREATE POLICY "Authenticated users can update permitted profiles"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = id
    OR (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    (SELECT auth.uid()) = id
    OR (SELECT public.is_current_user_admin())
  );

REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT UPDATE (
  display_name,
  avatar_url,
  bio,
  website,
  card_bg,
  alipay_qr,
  wechat_qr,
  enable_tipping,
  updated_at
) ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class AS relation
    JOIN pg_namespace AS namespace
      ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
      AND relation.relname = 'public_profiles'
      AND relation.relkind = 'v'
  ) THEN
    EXECUTE 'DROP VIEW public.public_profiles';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.public_profiles (
  id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  website TEXT,
  card_bg TEXT,
  created_at TIMESTAMPTZ,
  alipay_qr TEXT,
  wechat_qr TEXT,
  enable_tipping BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE public.public_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone"
  ON public.public_profiles;
CREATE POLICY "Public profiles are viewable by everyone"
  ON public.public_profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE ALL ON public.public_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_public_profile_projection()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.public_profiles (
    id,
    display_name,
    avatar_url,
    bio,
    website,
    card_bg,
    created_at,
    alipay_qr,
    wechat_qr,
    enable_tipping
  )
  VALUES (
    NEW.id,
    NEW.display_name,
    NEW.avatar_url,
    NEW.bio,
    NEW.website,
    NEW.card_bg,
    NEW.created_at,
    CASE WHEN NEW.enable_tipping THEN NEW.alipay_qr ELSE NULL END,
    CASE WHEN NEW.enable_tipping THEN NEW.wechat_qr ELSE NULL END,
    COALESCE(NEW.enable_tipping, false)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    display_name = EXCLUDED.display_name,
    avatar_url = EXCLUDED.avatar_url,
    bio = EXCLUDED.bio,
    website = EXCLUDED.website,
    card_bg = EXCLUDED.card_bg,
    created_at = EXCLUDED.created_at,
    alipay_qr = EXCLUDED.alipay_qr,
    wechat_qr = EXCLUDED.wechat_qr,
    enable_tipping = EXCLUDED.enable_tipping;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_public_profile_projection()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_profile_public_projection_change
  ON public.profiles;
CREATE TRIGGER on_profile_public_projection_change
  AFTER INSERT OR UPDATE OF
    display_name,
    avatar_url,
    bio,
    website,
    card_bg,
    created_at,
    alipay_qr,
    wechat_qr,
    enable_tipping
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_public_profile_projection();

INSERT INTO public.public_profiles (
  id,
  display_name,
  avatar_url,
  bio,
  website,
  card_bg,
  created_at,
  alipay_qr,
  wechat_qr,
  enable_tipping
)
SELECT
  id,
  display_name,
  avatar_url,
  bio,
  website,
  card_bg,
  created_at,
  CASE WHEN enable_tipping THEN alipay_qr ELSE NULL END,
  CASE WHEN enable_tipping THEN wechat_qr ELSE NULL END,
  COALESCE(enable_tipping, false)
FROM public.profiles
ON CONFLICT (id) DO UPDATE
SET
  display_name = EXCLUDED.display_name,
  avatar_url = EXCLUDED.avatar_url,
  bio = EXCLUDED.bio,
  website = EXCLUDED.website,
  card_bg = EXCLUDED.card_bg,
  created_at = EXCLUDED.created_at,
  alipay_qr = EXCLUDED.alipay_qr,
  wechat_qr = EXCLUDED.wechat_qr,
  enable_tipping = EXCLUDED.enable_tipping;

CREATE OR REPLACE FUNCTION public.set_user_admin(
  target_user_id UUID,
  enabled BOOLEAN
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required'
      USING ERRCODE = '42501';
  END IF;

  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Administrators cannot change their own role'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET
    is_admin = enabled,
    updated_at = NOW()
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user does not exist'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_admin(UUID, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_user_admin(UUID, BOOLEAN) TO authenticated;

-- ============================================================================
-- 3. Replace recursive role checks in table policies
-- ============================================================================

DROP POLICY IF EXISTS "Admins can view all posts" ON public.posts;
DROP POLICY IF EXISTS "Admins can insert posts" ON public.posts;
DROP POLICY IF EXISTS "Admins can update posts" ON public.posts;
DROP POLICY IF EXISTS "Admins can delete posts" ON public.posts;
DROP POLICY IF EXISTS "Posts can be deleted by owner" ON public.posts;
DROP POLICY IF EXISTS "Posts can be inserted by authenticated users" ON public.posts;
DROP POLICY IF EXISTS "Posts can be updated by owner" ON public.posts;
DROP POLICY IF EXISTS "Public posts are viewable by everyone, authors can view own"
  ON public.posts;
DROP POLICY IF EXISTS "Anonymous users can view published posts"
  ON public.posts;
DROP POLICY IF EXISTS "Authenticated users can view permitted posts"
  ON public.posts;

CREATE POLICY "Anonymous users can view published posts"
  ON public.posts FOR SELECT TO anon
  USING (published = true);
CREATE POLICY "Authenticated users can view permitted posts"
  ON public.posts FOR SELECT TO authenticated
  USING (
    published = true
    OR (SELECT public.is_current_user_admin())
  );
CREATE POLICY "Admins can insert posts"
  ON public.posts FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_current_user_admin()));
CREATE POLICY "Admins can update posts"
  ON public.posts FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));
CREATE POLICY "Admins can delete posts"
  ON public.posts FOR DELETE TO authenticated
  USING ((SELECT public.is_current_user_admin()));

REVOKE ALL ON public.posts FROM anon, authenticated;
GRANT SELECT ON public.posts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.posts TO authenticated;

DROP POLICY IF EXISTS "Admins can view own post autosaves"
  ON public.post_autosaves;
DROP POLICY IF EXISTS "Admins can insert own post autosaves"
  ON public.post_autosaves;
DROP POLICY IF EXISTS "Admins can update own post autosaves"
  ON public.post_autosaves;
DROP POLICY IF EXISTS "Admins can delete own post autosaves"
  ON public.post_autosaves;

CREATE POLICY "Admins can view own post autosaves"
  ON public.post_autosaves FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) = author_id
    AND (SELECT public.is_current_user_admin())
  );
CREATE POLICY "Admins can insert own post autosaves"
  ON public.post_autosaves FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = author_id
    AND (SELECT public.is_current_user_admin())
  );
CREATE POLICY "Admins can update own post autosaves"
  ON public.post_autosaves FOR UPDATE TO authenticated
  USING (
    (SELECT auth.uid()) = author_id
    AND (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    (SELECT auth.uid()) = author_id
    AND (SELECT public.is_current_user_admin())
  );
CREATE POLICY "Admins can delete own post autosaves"
  ON public.post_autosaves FOR DELETE TO authenticated
  USING (
    (SELECT auth.uid()) = author_id
    AND (SELECT public.is_current_user_admin())
  );

REVOKE ALL ON public.post_autosaves FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.post_autosaves TO authenticated;

DROP POLICY IF EXISTS "Admins can insert tags" ON public.tags;
DROP POLICY IF EXISTS "Admins can update tags" ON public.tags;
DROP POLICY IF EXISTS "Admins can delete tags" ON public.tags;
DROP POLICY IF EXISTS "Tags are viewable by everyone" ON public.tags;
DROP POLICY IF EXISTS "Tags can be deleted by authenticated users" ON public.tags;
DROP POLICY IF EXISTS "Tags can be inserted by authenticated users" ON public.tags;
DROP POLICY IF EXISTS "Tags can be updated by authenticated users" ON public.tags;

CREATE POLICY "Tags are viewable by everyone"
  ON public.tags FOR SELECT TO anon, authenticated
  USING (true);
CREATE POLICY "Admins can insert tags"
  ON public.tags FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_current_user_admin()));
CREATE POLICY "Admins can update tags"
  ON public.tags FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));
CREATE POLICY "Admins can delete tags"
  ON public.tags FOR DELETE TO authenticated
  USING ((SELECT public.is_current_user_admin()));

REVOKE ALL ON public.tags FROM anon, authenticated;
GRANT SELECT ON public.tags TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.tags TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can manage post_tags" ON public.post_tags;
DROP POLICY IF EXISTS "Admins can manage post_tags" ON public.post_tags;
DROP POLICY IF EXISTS "Users can view post tags" ON public.post_tags;
DROP POLICY IF EXISTS "Anonymous users can view published post tags"
  ON public.post_tags;
DROP POLICY IF EXISTS "Authenticated users can view permitted post tags"
  ON public.post_tags;
CREATE POLICY "Anonymous users can view published post tags"
  ON public.post_tags
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.posts AS related_post
      WHERE related_post.id = post_tags.post_id
        AND related_post.published = true
    )
  );
CREATE POLICY "Authenticated users can view permitted post tags"
  ON public.post_tags
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.posts AS related_post
      WHERE related_post.id = post_tags.post_id
        AND (
          related_post.published = true
          OR (SELECT public.is_current_user_admin())
        )
    )
  );

REVOKE ALL ON public.post_tags FROM anon, authenticated;
GRANT SELECT ON public.post_tags TO anon, authenticated;

DROP POLICY IF EXISTS "Admins can read stats_snapshots" ON public.stats_snapshots;
CREATE POLICY "Admins can read stats_snapshots"
  ON public.stats_snapshots FOR SELECT TO authenticated
  USING ((SELECT public.is_current_user_admin()));

REVOKE ALL ON public.stats_snapshots FROM anon, authenticated;
GRANT SELECT ON public.stats_snapshots TO authenticated;

-- ============================================================================
-- 4. Comments: enforce moderation and validate reply ownership
-- ============================================================================

CREATE OR REPLACE FUNCTION private.is_valid_comment_parent(
  candidate_parent_id UUID,
  candidate_post_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.comments AS parent_comment
    WHERE parent_comment.id = candidate_parent_id
      AND parent_comment.post_id = candidate_post_id
      AND parent_comment.approved = true
  );
$$;

REVOKE ALL ON FUNCTION private.is_valid_comment_parent(UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_valid_comment_parent(UUID, UUID)
  TO authenticated;

DROP POLICY IF EXISTS "Users can insert their own comments" ON public.comments;
DROP POLICY IF EXISTS "Admins can view all comments" ON public.comments;
DROP POLICY IF EXISTS "Admins can manage comments" ON public.comments;
DROP POLICY IF EXISTS "Approved comments are viewable by everyone"
  ON public.comments;
DROP POLICY IF EXISTS "Users can insert moderated comments" ON public.comments;
DROP POLICY IF EXISTS "Users can view their own comments" ON public.comments;
DROP POLICY IF EXISTS "Admins can update comments" ON public.comments;
DROP POLICY IF EXISTS "Admins can delete comments" ON public.comments;
DROP POLICY IF EXISTS "Anonymous users can view approved comments"
  ON public.comments;
DROP POLICY IF EXISTS "Authenticated users can view permitted comments"
  ON public.comments;

CREATE POLICY "Users can insert moderated comments"
  ON public.comments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = comments.user_id
    AND (
      comments.approved = false
      OR (SELECT public.is_current_user_admin())
    )
    AND (
      comments.parent_id IS NULL
      OR (
        SELECT private.is_valid_comment_parent(
          comments.parent_id,
          comments.post_id
        )
      )
    )
  );

CREATE POLICY "Anonymous users can view approved comments"
  ON public.comments FOR SELECT TO anon
  USING (approved = true);

CREATE POLICY "Authenticated users can view permitted comments"
  ON public.comments FOR SELECT TO authenticated
  USING (
    approved = true
    OR (SELECT auth.uid()) = comments.user_id
    OR (SELECT public.is_current_user_admin())
  );

CREATE POLICY "Admins can update comments"
  ON public.comments FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

CREATE POLICY "Admins can delete comments"
  ON public.comments FOR DELETE TO authenticated
  USING ((SELECT public.is_current_user_admin()));

REVOKE ALL ON public.comments FROM anon, authenticated;
GRANT SELECT ON public.comments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.comments TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_comment_reply_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  old_parent_id UUID;
  new_parent_id UUID;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    old_parent_id := OLD.parent_id;
  END IF;

  IF TG_OP <> 'DELETE' THEN
    new_parent_id := NEW.parent_id;
  END IF;

  IF old_parent_id IS NOT NULL THEN
    UPDATE public.comments AS parent_comment
    SET reply_count = (
      SELECT COUNT(*)::INTEGER
      FROM public.comments AS reply
      WHERE reply.parent_id = old_parent_id
        AND reply.approved = true
    )
    WHERE parent_comment.id = old_parent_id;
  END IF;

  IF new_parent_id IS NOT NULL AND new_parent_id IS DISTINCT FROM old_parent_id THEN
    UPDATE public.comments AS parent_comment
    SET reply_count = (
      SELECT COUNT(*)::INTEGER
      FROM public.comments AS reply
      WHERE reply.parent_id = new_parent_id
        AND reply.approved = true
    )
    WHERE parent_comment.id = new_parent_id;
  ELSIF new_parent_id IS NOT NULL AND TG_OP = 'UPDATE' THEN
    UPDATE public.comments AS parent_comment
    SET reply_count = (
      SELECT COUNT(*)::INTEGER
      FROM public.comments AS reply
      WHERE reply.parent_id = new_parent_id
        AND reply.approved = true
    )
    WHERE parent_comment.id = new_parent_id;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_comment_reply_count()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_comment_reply_change ON public.comments;
CREATE TRIGGER on_comment_reply_change
  AFTER INSERT OR DELETE OR UPDATE OF approved, parent_id
  ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_comment_reply_count();

UPDATE public.comments AS parent_comment
SET reply_count = (
  SELECT COUNT(*)::INTEGER
  FROM public.comments AS reply
  WHERE reply.parent_id = parent_comment.id
    AND reply.approved = true
);

-- ============================================================================
-- 5. Atomic public view counter
-- ============================================================================

CREATE OR REPLACE FUNCTION public.increment_post_view(post_slug TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  next_count INTEGER;
BEGIN
  UPDATE public.posts
  SET view_count = COALESCE(view_count, 0) + 1
  WHERE slug = post_slug
    AND published = true
  RETURNING view_count INTO next_count;

  RETURN next_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_post_view(TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_post_view(TEXT) TO anon, authenticated;

-- ============================================================================
-- 6. Transactional post and tag writes
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_post_tag_relations(
  target_post_id UUID,
  tag_names TEXT[],
  tag_slugs TEXT[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  tag_index INTEGER;
  resolved_tag_id UUID;
  tag_name TEXT;
  tag_slug TEXT;
BEGIN
  IF CARDINALITY(COALESCE(tag_names, ARRAY[]::TEXT[]))
    <> CARDINALITY(COALESCE(tag_slugs, ARRAY[]::TEXT[])) THEN
    RAISE EXCEPTION 'Tag names and slugs must have equal lengths'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.post_tags
  WHERE post_id = target_post_id;

  IF COALESCE(CARDINALITY(tag_names), 0) = 0 THEN
    RETURN;
  END IF;

  FOR tag_index IN 1..CARDINALITY(tag_names) LOOP
    tag_name := BTRIM(tag_names[tag_index]);
    tag_slug := BTRIM(tag_slugs[tag_index]);

    IF tag_name = '' OR tag_slug = '' THEN
      RAISE EXCEPTION 'Tag names and slugs cannot be empty'
        USING ERRCODE = '22023';
    END IF;

    BEGIN
      INSERT INTO public.tags (name, slug)
      VALUES (tag_name, tag_slug)
      ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
      RETURNING id INTO resolved_tag_id;
    EXCEPTION
      WHEN unique_violation THEN
        SELECT existing_tag.id
        INTO resolved_tag_id
        FROM public.tags AS existing_tag
        WHERE existing_tag.name = tag_name;

        IF resolved_tag_id IS NULL THEN
          INSERT INTO public.tags (name, slug)
          VALUES (
            tag_name,
            tag_slug || '-' || SUBSTRING(MD5(tag_name) FROM 1 FOR 8)
          )
          ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
          RETURNING id INTO resolved_tag_id;
        END IF;
    END;

    INSERT INTO public.post_tags (post_id, tag_id)
    VALUES (target_post_id, resolved_tag_id)
    ON CONFLICT (post_id, tag_id) DO NOTHING;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_post_tag_relations(UUID, TEXT[], TEXT[])
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_post_with_tags(
  p_title TEXT,
  p_slug TEXT,
  p_content TEXT,
  p_excerpt TEXT,
  p_cover_image TEXT,
  p_tag_names TEXT[],
  p_tag_slugs TEXT[],
  p_category TEXT,
  p_published BOOLEAN
)
RETURNS SETOF public.posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  created_post public.posts%ROWTYPE;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.posts (
    title,
    slug,
    content,
    excerpt,
    cover_image,
    category,
    published,
    published_at,
    author_id
  )
  VALUES (
    p_title,
    p_slug,
    p_content,
    p_excerpt,
    p_cover_image,
    p_category,
    p_published,
    CASE WHEN p_published THEN NOW() ELSE NULL END,
    auth.uid()
  )
  RETURNING * INTO created_post;

  PERFORM public.sync_post_tag_relations(
    created_post.id,
    p_tag_names,
    p_tag_slugs
  );

  RETURN NEXT created_post;
END;
$$;

REVOKE ALL ON FUNCTION public.create_post_with_tags(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[], TEXT, BOOLEAN
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_post_with_tags(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[], TEXT, BOOLEAN
) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_post_with_tags(
  p_current_slug TEXT,
  p_title TEXT,
  p_new_slug TEXT,
  p_content TEXT,
  p_excerpt TEXT,
  p_cover_image TEXT,
  p_tag_names TEXT[],
  p_tag_slugs TEXT[],
  p_category TEXT,
  p_published BOOLEAN
)
RETURNS SETOF public.posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  updated_post public.posts%ROWTYPE;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator access required'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.posts AS post
  SET
    title = p_title,
    slug = p_new_slug,
    content = p_content,
    excerpt = p_excerpt,
    cover_image = p_cover_image,
    category = p_category,
    published = p_published,
    published_at = CASE
      WHEN p_published THEN COALESCE(post.published_at, NOW())
      ELSE NULL
    END,
    updated_at = NOW()
  WHERE post.slug = p_current_slug
  RETURNING * INTO updated_post;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM public.sync_post_tag_relations(
    updated_post.id,
    p_tag_names,
    p_tag_slugs
  );

  RETURN NEXT updated_post;
END;
$$;

REVOKE ALL ON FUNCTION public.update_post_with_tags(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[], TEXT, BOOLEAN
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_post_with_tags(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[], TEXT, BOOLEAN
) TO authenticated;

-- ============================================================================
-- 7. Registration, derived data, timestamps, and analytics
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    display_name,
    card_bg,
    avatar_url,
    last_sign_in_at
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'name', ''),
      NULLIF(NEW.raw_user_meta_data->>'user_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'preferred_username', ''),
      SPLIT_PART(NEW.email, '@', 1)
    ),
    'default',
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'avatar_url', ''),
      NULLIF(NEW.raw_user_meta_data->>'picture', '')
    ),
    COALESCE(NEW.last_sign_in_at, NOW())
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    last_sign_in_at = EXCLUDED.last_sign_in_at;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.sync_auth_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.profiles
  SET
    email = NEW.email,
    last_sign_in_at = NEW.last_sign_in_at,
    display_name = COALESCE(
      profiles.display_name,
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'name', ''),
      NULLIF(NEW.raw_user_meta_data->>'user_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'preferred_username', ''),
      SPLIT_PART(NEW.email, '@', 1)
    ),
    avatar_url = COALESCE(
      profiles.avatar_url,
      NULLIF(NEW.raw_user_meta_data->>'avatar_url', ''),
      NULLIF(NEW.raw_user_meta_data->>'picture', '')
    ),
    updated_at = NOW()
  WHERE profiles.id = NEW.id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_auth_user_profile()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email, last_sign_in_at, raw_user_meta_data
  ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_auth_user_profile();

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

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.update_updated_at_column()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Reading an article must not invalidate an editor's revision.
DROP TRIGGER IF EXISTS set_posts_updated_at ON public.posts;
CREATE TRIGGER set_posts_updated_at
  BEFORE UPDATE OF title, slug, excerpt, content, cover_image, published, published_at, featured, category, author_id ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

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

DROP TRIGGER IF EXISTS set_post_autosaves_updated_at ON public.post_autosaves;
CREATE TRIGGER set_post_autosaves_updated_at
  BEFORE UPDATE ON public.post_autosaves
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS set_comments_updated_at ON public.comments;
CREATE TRIGGER set_comments_updated_at
  BEFORE UPDATE ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS set_stats_snapshots_updated_at
  ON public.stats_snapshots;
CREATE TRIGGER set_stats_snapshots_updated_at
  BEFORE UPDATE ON public.stats_snapshots
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.calculate_daily_stats()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  analytics_timezone CONSTANT TEXT := 'Asia/Shanghai';
  snapshot_date DATE :=
    (NOW() AT TIME ZONE analytics_timezone)::DATE - 1;
  snapshot_start TIMESTAMPTZ :=
    snapshot_date::TIMESTAMP AT TIME ZONE analytics_timezone;
  snapshot_end TIMESTAMPTZ := snapshot_start + INTERVAL '1 day';
  previous_total_views INTEGER := 0;
  current_total_views INTEGER := 0;
BEGIN
  SELECT snapshot.total_views
  INTO previous_total_views
  FROM public.stats_snapshots AS snapshot
  WHERE snapshot.date < snapshot_date
  ORDER BY snapshot.date DESC
  LIMIT 1;

  SELECT COALESCE(SUM(post.view_count), 0)::INTEGER
  INTO current_total_views
  FROM public.posts AS post
  WHERE post.published = true;

  INSERT INTO public.stats_snapshots (
    date,
    total_posts,
    total_views,
    total_comments,
    total_users,
    new_posts_today,
    new_views_today,
    new_comments_today,
    new_users_today,
    active_users_today
  )
  SELECT
    snapshot_date,
    (SELECT COUNT(*)::INTEGER FROM public.posts WHERE published = true),
    current_total_views,
    (SELECT COUNT(*)::INTEGER FROM public.comments),
    (SELECT COUNT(*)::INTEGER FROM public.profiles),
    (
      SELECT COUNT(*)::INTEGER
      FROM public.posts
      WHERE published = true
        AND published_at >= snapshot_start
        AND published_at < snapshot_end
    ),
    GREATEST(current_total_views - COALESCE(previous_total_views, 0), 0),
    (
      SELECT COUNT(*)::INTEGER
      FROM public.comments
      WHERE created_at >= snapshot_start
        AND created_at < snapshot_end
    ),
    (
      SELECT COUNT(*)::INTEGER
      FROM public.profiles
      WHERE created_at >= snapshot_start
        AND created_at < snapshot_end
    ),
    (
      SELECT COUNT(DISTINCT user_id)::INTEGER
      FROM public.comments
      WHERE created_at >= snapshot_start
        AND created_at < snapshot_end
    )
  ON CONFLICT (date) DO UPDATE
  SET
    total_posts = EXCLUDED.total_posts,
    total_views = EXCLUDED.total_views,
    total_comments = EXCLUDED.total_comments,
    total_users = EXCLUDED.total_users,
    new_posts_today = EXCLUDED.new_posts_today,
    new_views_today = EXCLUDED.new_views_today,
    new_comments_today = EXCLUDED.new_comments_today,
    new_users_today = EXCLUDED.new_users_today,
    active_users_today = EXCLUDED.active_users_today,
    updated_at = NOW();
END;
$$;

REVOKE ALL ON FUNCTION public.calculate_daily_stats()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_daily_stats() TO service_role;

-- ============================================================================
-- 8. Version storage configuration and ownership policies
-- ============================================================================

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES
  (
    'avatars',
    'avatars',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'blog-images',
    'blog-images',
    true,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  )
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public can read avatar objects" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own avatar objects" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own avatar objects" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own avatar objects" ON storage.objects;
DROP POLICY IF EXISTS "Public can read post image objects" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload post image objects" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update post image objects" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete post image objects" ON storage.objects;
DROP POLICY IF EXISTS "Avatar public view policy" ON storage.objects;
DROP POLICY IF EXISTS "Avatar upload policy" ON storage.objects;
DROP POLICY IF EXISTS "Images can be deleted by owner" ON storage.objects;
DROP POLICY IF EXISTS "Images can be downloaded by everyone" ON storage.objects;
DROP POLICY IF EXISTS "Images can be uploaded by authenticated users"
  ON storage.objects;

CREATE POLICY "Users can upload their own avatar objects"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
  );

CREATE POLICY "Users can update their own avatar objects"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
  );

CREATE POLICY "Users can delete their own avatar objects"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
  );

CREATE POLICY "Admins can upload post image objects"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'blog-images'
    AND (SELECT public.is_current_user_admin())
  );

CREATE POLICY "Admins can update post image objects"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'blog-images'
    AND (SELECT public.is_current_user_admin())
  )
  WITH CHECK (
    bucket_id = 'blog-images'
    AND (SELECT public.is_current_user_admin())
  );

CREATE POLICY "Admins can delete post image objects"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'blog-images'
    AND (SELECT public.is_current_user_admin())
  );

-- ============================================================================
-- 9. Query indexes
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_posts_author
  ON public.posts (author_id);

CREATE INDEX IF NOT EXISTS idx_posts_public_listing
  ON public.posts (featured DESC, created_at DESC)
  WHERE published = true;

CREATE INDEX IF NOT EXISTS idx_posts_public_category
  ON public.posts (category, created_at DESC)
  WHERE published = true;

CREATE INDEX IF NOT EXISTS idx_tags_popularity
  ON public.tags (post_count DESC, name);

CREATE INDEX IF NOT EXISTS idx_post_tags_tag_id
  ON public.post_tags (tag_id);

CREATE INDEX IF NOT EXISTS idx_comments_post_id
  ON public.comments (post_id);

CREATE INDEX IF NOT EXISTS idx_comments_user_id
  ON public.comments (user_id);

CREATE INDEX IF NOT EXISTS idx_comments_parent_id
  ON public.comments (parent_id)
  WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_comments_public_thread
  ON public.comments (post_id, created_at DESC)
  WHERE approved = true;

CREATE INDEX IF NOT EXISTS idx_comments_pending
  ON public.comments (created_at DESC)
  WHERE approved = false;

CREATE INDEX IF NOT EXISTS idx_stats_snapshots_created_at
  ON public.stats_snapshots (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_posts_published_at
  ON public.posts (published_at DESC)
  WHERE published = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_post_autosaves_author_post
  ON public.post_autosaves (author_id, post_id)
  WHERE post_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_post_autosaves_author_new
  ON public.post_autosaves (author_id)
  WHERE post_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_post_autosaves_post_id
  ON public.post_autosaves (post_id);

CREATE INDEX IF NOT EXISTS idx_post_autosaves_author_updated_at
  ON public.post_autosaves (author_id, updated_at DESC);

-- ============================================================================
-- 10. Daily analytics schedule
-- ============================================================================

DO $$
DECLARE
  existing_job_id BIGINT;
BEGIN
  FOR existing_job_id IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'daily-stats-snapshot'
  LOOP
    PERFORM cron.unschedule(existing_job_id);
  END LOOP;

  PERFORM cron.schedule(
    'daily-stats-snapshot',
    '5 16 * * *',
    'SELECT public.calculate_daily_stats()'
  );
END;
$$;

-- ============================================================================
-- 11. Object documentation
-- ============================================================================

COMMENT ON TABLE public.profiles IS
  'Private user profiles linked to auth.users; protected by RLS.';
COMMENT ON TABLE public.public_profiles IS
  'Read-only public projection of non-sensitive profile fields.';
COMMENT ON TABLE public.posts IS
  'Blog posts with publication state and transitional JSON tag names.';
COMMENT ON TABLE public.post_autosaves IS
  'Private administrator autosaves kept separate from published post content.';
COMMENT ON TABLE public.tags IS
  'Canonical tag definitions with derived published-post counts.';
COMMENT ON TABLE public.post_tags IS
  'Canonical many-to-many relation between posts and tags.';
COMMENT ON TABLE public.comments IS
  'Moderated, threaded comments; reply_count includes approved replies only.';
COMMENT ON TABLE public.stats_snapshots IS
  'Daily analytics snapshots generated by calculate_daily_stats.';

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE
  public.profiles,
  public.public_profiles,
  public.posts,
  public.post_autosaves,
  public.tags,
  public.post_tags,
  public.comments,
  public.stats_snapshots
TO service_role;

-- ============================================================================
-- 12. Translation drafts, published translations and revision checks
-- ============================================================================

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

-- One site, with separate working and published copies of the introduction and links.
CREATE TABLE IF NOT EXISTS public.reader_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  draft jsonb NOT NULL CHECK (jsonb_typeof(draft) = 'object'),
  published jsonb CHECK (jsonb_typeof(published) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reader_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reader_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.reader_settings TO authenticated;
DROP POLICY IF EXISTS "Only admins manage reader settings" ON public.reader_settings;
CREATE POLICY "Only admins manage reader settings"
  ON public.reader_settings FOR ALL TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

CREATE OR REPLACE FUNCTION public.read_published_settings()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT settings.published FROM public.reader_settings AS settings WHERE settings.id;
$$;
REVOKE ALL ON FUNCTION public.read_published_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_published_settings() TO anon, authenticated;

-- Anonymous reader analytics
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
