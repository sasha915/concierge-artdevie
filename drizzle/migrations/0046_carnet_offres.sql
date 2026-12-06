-- 6 décembre : les offres du moment sont tenues dans ClickUp (Conciergerie > Carnet > Offres) et copiées dans
-- public.offers à chaque copie du carnet, en sens unique. L'application ne fait plus que les montrer.
-- clickup_task_id repère les offres venues de ClickUp ; photo_source évite de recopier une photo inchangée.
-- L'application tolère l'absence de cette migration tant qu'elle n'est pas passée. Rejouable.

ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS clickup_task_id text;
ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS photo_source text;
CREATE UNIQUE INDEX IF NOT EXISTS offers_clickup_task_id_key ON public.offers (clickup_task_id);

-- Journal de copie : nombre d'offres copiées.
ALTER TABLE public.carnet_sync_runs ADD COLUMN IF NOT EXISTS offers integer;
