-- 6 décembre : le carnet devient un dossier ClickUp « Carnet » (Adresses, Expériences, Prestataires).
-- 1. Les expériences (liste Conciergerie > Carnet > Expériences) sont copiées dans l'application, en sens unique,
--    comme les adresses. Aucune donnée interne : ni prestataire (« Réalisée par »), ni coût, prix de vente, formule,
--    cible, conditions, note interne. La liste Prestataires n'est jamais copiée.
-- 2. Une offre peut être rattachée à une adresse ou à une expérience, et porte une date de fin.
-- L'application tolère l'absence de cette migration tant qu'elle n'est pas passée. Rejouable.

CREATE TABLE IF NOT EXISTS public.experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clickup_task_id text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  city text,
  address text,
  latitude double precision,
  longitude double precision,
  duration text,
  capacity text,
  season text,
  occasions text[] NOT NULL DEFAULT '{}',
  presentation_fr text,
  presentation_en text,
  photo_path text,
  photo_source text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS experiences_category_idx ON public.experiences (category);

ALTER TABLE public.experiences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.experiences FROM anon, authenticated;
GRANT SELECT ON public.experiences TO authenticated;
GRANT ALL ON public.experiences TO service_role;
DROP POLICY IF EXISTS "Expériences visibles des membres" ON public.experiences;
CREATE POLICY "Expériences visibles des membres" ON public.experiences FOR SELECT TO authenticated USING (public.is_member(auth.uid()));
DROP POLICY IF EXISTS "Comptes désactivés exclus" ON public.experiences;
CREATE POLICY "Comptes désactivés exclus" ON public.experiences AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.account_enabled(auth.uid())) WITH CHECK (public.account_enabled(auth.uid()));
-- Les photos des expériences vont dans l'espace privé « address-photos », sous le préfixe experiences/.

-- Journal de copie : nombre d'expériences visibles.
ALTER TABLE public.carnet_sync_runs ADD COLUMN IF NOT EXISTS experiences integer;

-- Offres : rattachement à une fiche du carnet et date de fin (l'offre disparaît d'elle-même le lendemain).
ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS address_id uuid REFERENCES public.addresses(id) ON DELETE SET NULL;
ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL;
ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS ends_on date;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'offers_one_link') THEN
    ALTER TABLE public.offers ADD CONSTRAINT offers_one_link CHECK (address_id IS NULL OR experience_id IS NULL);
  END IF;
END $$;
DROP POLICY IF EXISTS "Offres publiées visibles publiquement" ON public.offers;
CREATE POLICY "Offres publiées visibles publiquement" ON public.offers FOR SELECT TO anon, authenticated
  USING (published = true AND (ends_on IS NULL OR ends_on >= (now() AT TIME ZONE 'Europe/Paris')::date));
