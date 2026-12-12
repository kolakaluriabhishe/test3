-- 1. Create private Supabase Storage bucket for personal Doctor & Patient files
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('user-files', 'user-files', false, 20971520)
ON CONFLICT (id) DO NOTHING;

-- 2. Strict Storage RLS: users & doctors can ONLY view/upload/update/delete inside their own <user_id>/ folder
CREATE POLICY "Users can view own storage files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'user-files'
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);

CREATE POLICY "Users can upload own storage files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'user-files'
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);

CREATE POLICY "Users can update own storage files"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'user-files'
  AND (storage.foldername(name))[1] = (select auth.uid())::text
)
WITH CHECK (
  bucket_id = 'user-files'
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);

CREATE POLICY "Users can delete own storage files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'user-files'
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);

-- 3. File metadata table (strictly private per owner_id)
CREATE TABLE IF NOT EXISTS public.user_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  owner_role TEXT NOT NULL CHECK (owner_role IN ('doctor', 'user')),
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  mime_type TEXT,
  file_size BIGINT NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'General',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_files_owner_created
  ON public.user_files(owner_id, created_at DESC);

ALTER TABLE public.user_files ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_files TO authenticated;

CREATE POLICY "Users can view only their own files"
ON public.user_files FOR SELECT
TO authenticated
USING ((select auth.uid()) = owner_id);

CREATE POLICY "Users can insert only their own files"
ON public.user_files FOR INSERT
TO authenticated
WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY "Users can update only their own files"
ON public.user_files FOR UPDATE
TO authenticated
USING ((select auth.uid()) = owner_id)
WITH CHECK ((select auth.uid()) = owner_id);

CREATE POLICY "Users can delete only their own files"
ON public.user_files FOR DELETE
TO authenticated
USING ((select auth.uid()) = owner_id);
