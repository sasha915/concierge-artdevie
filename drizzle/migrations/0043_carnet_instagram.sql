-- 6 décembre : lien Instagram des adresses du carnet (champ « Instagram » de ClickUp), affiché aux membres.
-- L'application tolère l'absence de la colonne tant que cette migration n'est pas passée. Rejouable.
ALTER TABLE public.addresses ADD COLUMN IF NOT EXISTS instagram text;
