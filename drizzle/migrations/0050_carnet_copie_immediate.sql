-- 6 décembre (décision de Sasha) : copie immédiate du carnet. ClickUp prévient l'application à chaque modification
-- d'une tâche du dossier Carnet (webhook ClickUp, signé) ; l'application note la demande, et une tâche planifiée
-- passe chaque minute lancer la copie s'il y a une demande en attente. La copie horaire reste en filet de sécurité.
-- Rejouable.

CREATE TABLE IF NOT EXISTS public.carnet_webhook (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  clickup_webhook_id text,
  secret text,
  endpoint text,
  pending_since timestamptz,
  last_event_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.carnet_webhook ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.carnet_webhook FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.carnet_webhook TO service_role;

-- Chaque minute : une copie seulement si ClickUp a signalé un changement depuis la dernière.
CREATE OR REPLACE FUNCTION public.kick_carnet_sync_if_pending()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  claimed integer;
BEGIN
  UPDATE public.carnet_webhook SET pending_since = NULL WHERE id = 1 AND pending_since IS NOT NULL;
  GET DIAGNOSTICS claimed = ROW_COUNT;
  IF claimed > 0 THEN
    PERFORM public.kick_carnet_sync();
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.kick_carnet_sync_if_pending() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kick_carnet_sync_if_pending() TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'art-de-vie-carnet-immediat') THEN
    PERFORM cron.schedule('art-de-vie-carnet-immediat', '* * * * *', 'SELECT public.kick_carnet_sync_if_pending()');
  END IF;
END $$;
