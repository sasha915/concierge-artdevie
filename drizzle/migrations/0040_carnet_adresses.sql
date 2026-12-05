-- 5 décembre : carnet d'adresses présenté aux membres.
-- Sens unique ClickUp → application : l'équipe tient Conciergerie > Carnet d'adresses ; seules les adresses
-- au statut « recommandé » et cochées « Visible membres » sont copiées ici, sans aucun champ interne
-- (conditions, commission, contacts, note interne, relation, téléphone, horaires restent dans ClickUp).
-- Les membres lisent ; seules les fonctions serveur écrivent. Écrite pour pouvoir être rejouée.

CREATE TABLE IF NOT EXISTS public.addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clickup_task_id text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  city text,
  address text,
  latitude double precision,
  longitude double precision,
  specialties text[] NOT NULL DEFAULT '{}',
  occasions text[] NOT NULL DEFAULT '{}',
  price_range text,
  website text,
  presentation_fr text,
  presentation_en text,
  photo_path text,
  photo_source text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS addresses_category_idx ON public.addresses (category);
CREATE INDEX IF NOT EXISTS addresses_city_idx ON public.addresses (city);

ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.addresses FROM anon, authenticated;
GRANT SELECT ON public.addresses TO authenticated;
GRANT ALL ON public.addresses TO service_role;
DROP POLICY IF EXISTS "Adresses visibles des membres" ON public.addresses;
CREATE POLICY "Adresses visibles des membres" ON public.addresses FOR SELECT TO authenticated USING (public.is_member(auth.uid()));
DROP POLICY IF EXISTS "Comptes désactivés exclus" ON public.addresses;
CREATE POLICY "Comptes désactivés exclus" ON public.addresses AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.account_enabled(auth.uid())) WITH CHECK (public.account_enabled(auth.uid()));

-- Photos : espace privé, lisible par les membres (liens signés), écrit par le serveur seulement.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('address-photos', 'address-photos', false, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "Photos d adresses lisibles par les membres" ON storage.objects;
CREATE POLICY "Photos d adresses lisibles par les membres" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'address-photos' AND public.is_member(auth.uid()) AND public.account_enabled(auth.uid()));

-- Demande faite depuis une adresse : reliée à l'adresse (et, dans ClickUp, au champ « Demandes liées » du carnet).
ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS address_id uuid REFERENCES public.addresses(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS requests_address_id_idx ON public.requests (address_id);

-- Journal de la dernière copie du carnet (affiché à l'équipe).
CREATE TABLE IF NOT EXISTS public.carnet_sync_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  kept integer,
  removed integer,
  error text
);
ALTER TABLE public.carnet_sync_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.carnet_sync_runs FROM anon, authenticated;
GRANT ALL ON public.carnet_sync_runs TO service_role;

-- Copie automatique toutes les heures, une fois l'application publiée (même adresse et même secret que les alertes WhatsApp).
CREATE OR REPLACE FUNCTION public.kick_carnet_sync()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  endpoint text;
  webhook_secret text;
BEGIN
  SELECT decrypted_secret INTO webhook_secret FROM vault.decrypted_secrets WHERE name = 'notify_concierge_webhook_secret' LIMIT 1;
  SELECT decrypted_secret INTO endpoint FROM vault.decrypted_secrets WHERE name = 'notify_concierge_endpoint' LIMIT 1;
  IF webhook_secret IS NULL OR endpoint IS NULL THEN
    RETURN;
  END IF;
  PERFORM net.http_post(
    url := replace(endpoint, '/api/public/notify-concierge', '/api/public/carnet-sync'),
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer ' || webhook_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
END;
$$;
REVOKE ALL ON FUNCTION public.kick_carnet_sync() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kick_carnet_sync() TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'art-de-vie-carnet') THEN
    PERFORM cron.schedule('art-de-vie-carnet', '17 * * * *', 'SELECT public.kick_carnet_sync()');
  END IF;
END $$;

-- Le lien d'une demande à une adresse part aussi vers ClickUp.
DROP TRIGGER IF EXISTS clickup_sync_request ON public.requests;
CREATE TRIGGER clickup_sync_request AFTER INSERT OR UPDATE OF status, title, description, category, scheduled_date, scheduled_time, guests, concierge_id, amount_cents, delegate_record, address_id
  ON public.requests FOR EACH ROW EXECUTE FUNCTION public.clickup_enqueue_trigger();
