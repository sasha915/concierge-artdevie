-- 29 décembre : les fonctions de contrôle d'accès ne répondent plus que pour l'appelant lui-même
-- (ou pour le serveur, rôle service). Toutes les règles RLS les appellent avec auth.uid().

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT (_user_id = (SELECT auth.uid()) OR coalesce((SELECT auth.role()), '') = 'service_role')
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_team(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT (_user_id = (SELECT auth.uid()) OR coalesce((SELECT auth.role()), '') = 'service_role')
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin'::public.app_role, 'concierge'::public.app_role))
$$;

CREATE OR REPLACE FUNCTION public.is_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT (_user_id = (SELECT auth.uid()) OR coalesce((SELECT auth.role()), '') = 'service_role')
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND disabled_at IS NULL)
$$;

-- Pour un autre compte que le sien, la réponse est toujours « non » (aucun état révélé).
CREATE OR REPLACE FUNCTION public.account_enabled(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT (_user_id IS NOT DISTINCT FROM (SELECT auth.uid()) OR coalesce((SELECT auth.role()), '') = 'service_role')
    AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND disabled_at IS NOT NULL)
$$;