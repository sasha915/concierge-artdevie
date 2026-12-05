-- 6 décembre : catégories unifiées pour les demandes, les offres et le carnet d'adresses.
-- « Soins » devient « Bien-être », « Billetterie » devient « Événements » ;
-- les offres passent sur la même liste (Restaurant → Tables, Voyage → Séjours, Culture → Événements).
-- L'application relit déjà les anciennes valeurs sous leur nouveau nom (request-categories.ts) ; cette migration réécrit les données. Rejouable.
UPDATE public.requests SET category = 'Bien-être' WHERE category = 'Soins';
UPDATE public.requests SET category = 'Événements' WHERE category = 'Billetterie';
UPDATE public.recurring_requests SET category = 'Bien-être' WHERE category = 'Soins';
UPDATE public.recurring_requests SET category = 'Événements' WHERE category = 'Billetterie';
UPDATE public.offers SET category = 'Tables' WHERE category = 'Restaurant';
UPDATE public.offers SET category = 'Séjours' WHERE category = 'Voyage';
UPDATE public.offers SET category = 'Événements' WHERE category = 'Culture';
UPDATE public.addresses SET category = 'Bien-être' WHERE category = 'Soins';
UPDATE public.addresses SET category = 'Événements' WHERE category = 'Billetterie';
