/**
 * Catégories de prestation (5 décembre) : une seule liste pour la demande du membre, du proche et de l'équipe,
 * identique au champ « Catégorie » du carnet d'adresses dans ClickUp (Conciergerie > Carnet d'adresses).
 * Les valeurs restent en français en base et sont traduites à l'affichage.
 */
export const REQUEST_CATEGORIES = [
  "Tables",
  "Nuits",
  "Séjours",
  "Transferts",
  "Bien-être",
  "Événements",
  "Shopping",
  "Sur mesure",
] as const;

export type RequestCategory = (typeof REQUEST_CATEGORIES)[number];

/** Sous-titre de chaque catégorie (écran « Nouvelle demande », carnet d'adresses). */
export const CATEGORY_NOTES: Record<RequestCategory, string> = {
  Tables: "Restaurants et tables privées",
  Nuits: "Bars, clubs et soirées",
  "Séjours": "Hôtels, villas, yachts et escapades",
  Transferts: "Chauffeurs, jets et trajets privés",
  "Bien-être": "Spa, soins et sport à domicile",
  "Événements": "Concerts, matchs, spectacles et expositions",
  Shopping: "Mode, cadeaux et achats privés",
  "Sur mesure": "Intendance, sécurité, démarches et le reste",
};

/**
 * Anciennes valeurs (catégories de demande avant le 6 décembre, catégories d'offres avant l'unification) :
 * relues sous leur nom actuel tant que la migration 0042 n'a pas réécrit les données.
 */
const LEGACY: Record<string, RequestCategory> = {
  Soins: "Bien-être",
  Billetterie: "Événements",
  Restaurant: "Tables",
  Voyage: "Séjours",
  Culture: "Événements",
};

/** Nom actuel d'une catégorie, quelle que soit la valeur enregistrée. */
export function currentCategory(value: string): string {
  return LEGACY[value] ?? value;
}

export function isRequestCategory(value: unknown): value is RequestCategory {
  return typeof value === "string" && (REQUEST_CATEGORIES as readonly string[]).includes(value);
}

/** « Couverts » pour une table, « Personnes » ailleurs. */
export function guestsLabelFor(category: string): "Couverts" | "Personnes" {
  return category === "Tables" ? "Couverts" : "Personnes";
}
