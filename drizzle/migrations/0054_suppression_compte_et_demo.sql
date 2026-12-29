-- 29 décembre (préparation App Store et Google Play, décision de Sasha) :
-- 1) un membre peut supprimer son compte depuis l'application : le compte est fermé aussitôt, l'équipe voit la demande
--    dans « À surveiller » et anonymise la fiche (anonymize_member) ; les factures restent (obligation comptable) ;
-- 2) compte de démonstration pour les vérificateurs d'Apple et de Google : aucune alerte WhatsApp, rien vers ClickUp.
-- Colonnes non modifiables par les membres (droits d'écriture par colonne, migration 0029). Rejouable.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;
