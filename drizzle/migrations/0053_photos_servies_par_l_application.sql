-- 29 décembre : les photos passent par /api/public/photo (droit relu à chaque consultation) ; plus aucune lecture
-- directe du stockage par les membres, donc plus de lien signé qu'un compte pourrait se créer lui-même.
DROP POLICY IF EXISTS "Photos d adresses lisibles par les membres" ON storage.objects;
DROP POLICY IF EXISTS "Images d offres publiees pour membres actifs" ON storage.objects;