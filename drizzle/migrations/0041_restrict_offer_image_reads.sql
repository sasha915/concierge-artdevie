DROP POLICY IF EXISTS "Images d offres lisibles publiquement" ON storage.objects;
CREATE POLICY "Images d offres publiees pour membres actifs" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'offer-images'
  AND public.is_member((SELECT auth.uid()))
  AND public.account_enabled((SELECT auth.uid()))
  AND EXISTS (
    SELECT 1 FROM public.offers o
    WHERE o.published = true AND o.image_url = storage.objects.name
  )
);