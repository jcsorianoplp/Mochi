-- Mochi: Private Android APK release metadata and Storage bucket for in-app updates.

CREATE TABLE IF NOT EXISTS public.app_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL CHECK (platform IN ('android')),
  version_code int NOT NULL,
  version_name text NOT NULL,
  apk_path text NOT NULL,
  release_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, version_code)
);

CREATE INDEX IF NOT EXISTS idx_app_releases_platform_version
  ON public.app_releases (platform, version_code DESC);

ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;

-- Only signed-in users who belong to a Mochi space can read release metadata
DROP POLICY IF EXISTS "app_releases_select_authenticated_member" ON public.app_releases;
CREATE POLICY "app_releases_select_authenticated_member" ON public.app_releases
  FOR SELECT TO authenticated
  USING (private.get_my_room_id() IS NOT NULL);

-- Private Storage bucket for downloadable Mochi Android APK updates (max 50MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mochi-releases',
  'mochi-releases',
  false,
  52428800,
  ARRAY[
    'application/vnd.android.package-archive',
    'application/octet-stream',
    'application/json'
  ]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "mochi_releases_select_member" ON storage.objects;
CREATE POLICY "mochi_releases_select_member" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mochi-releases'
    AND private.get_my_room_id() IS NOT NULL
  );