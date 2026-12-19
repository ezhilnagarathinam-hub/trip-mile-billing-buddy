-- Create a Storage bucket for temporary odometer photos (deleted once admin verifies)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'odometer-photos',
  'odometer-photos',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users (drivers & admins) to upload odometer photos
DROP POLICY IF EXISTS "odometer photos upload" ON storage.objects;
CREATE POLICY "odometer photos upload" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'odometer-photos');

-- Allow authenticated users to view odometer photos
DROP POLICY IF EXISTS "odometer photos read" ON storage.objects;
CREATE POLICY "odometer photos read" ON storage.objects
FOR SELECT TO public
USING (bucket_id = 'odometer-photos');

-- Allow admins to delete odometer photos after verification
DROP POLICY IF EXISTS "odometer photos admin delete" ON storage.objects;
CREATE POLICY "odometer photos admin delete" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'odometer-photos'
  AND public.has_role(auth.uid(), 'admin'::public.app_role)
);
