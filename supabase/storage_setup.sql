-- =====================================================
-- Supabase Storage Buckets Setup
-- Run this in the Supabase SQL editor after migrations
-- =====================================================

-- Create floor-plans bucket (private)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'floor-plans',
  'floor-plans',
  false,
  52428800,  -- 50MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

-- Create marker-photos bucket (private)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'marker-photos',
  'marker-photos',
  false,
  20971520,  -- 20MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
ON CONFLICT (id) DO NOTHING;

-- =====================================================
-- Storage RLS Policies
-- =====================================================

-- floor-plans: org members can read/write their own org's files
CREATE POLICY "org members can read floor plans"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1] = my_org_id()::text
  );

CREATE POLICY "editors can upload floor plans"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1] = my_org_id()::text
    AND my_role() IN ('admin', 'editor')
  );

CREATE POLICY "editors can update floor plans"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1] = my_org_id()::text
    AND my_role() IN ('admin', 'editor')
  );

CREATE POLICY "admins can delete floor plans"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1] = my_org_id()::text
    AND my_role() IN ('admin', 'editor')
  );

-- marker-photos: same pattern
CREATE POLICY "org members can read marker photos"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'marker-photos'
    AND (storage.foldername(name))[1] = my_org_id()::text
  );

CREATE POLICY "editors can upload marker photos"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'marker-photos'
    AND (storage.foldername(name))[1] = my_org_id()::text
    AND my_role() IN ('admin', 'editor')
  );

CREATE POLICY "editors can delete marker photos"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'marker-photos'
    AND (storage.foldername(name))[1] = my_org_id()::text
    AND my_role() IN ('admin', 'editor')
  );
