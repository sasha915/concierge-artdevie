-- 6 décembre (décision de Sasha) : formule « Club » pour les membres dont l'adhésion est payée par leur club
-- (Paris Basketball…). Aucun prélèvement au membre (tarif 0), aucune commission sur ses prestations,
-- concierge attribué obligatoire comme en Signature (règles dans src/lib/plan-rules.ts). Rejouable.
INSERT INTO public.membership_plans (name, price_cents, period, min_commitment_months)
VALUES ('Club', 0, 'an', NULL)
ON CONFLICT (name) DO NOTHING;
