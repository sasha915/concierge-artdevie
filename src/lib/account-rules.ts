/**
 * Suppression du compte par le membre et compte de démonstration (29 décembre) : règles pures, testées.
 * Apple et Google exigent qu'un compte créé puisse être supprimé depuis l'application elle-même.
 */

/**
 * Délai annoncé au membre pour l'effacement de ses données (l'équipe anonymise la fiche depuis « À surveiller ») :
 * trois mois, comme la politique de confidentialité du site (décision de Sasha, 29 décembre).
 */
export const ERASURE_DAYS = 90;

/** Raison du refus d'une suppression demandée par le compte lui-même, ou null si elle peut être faite. */
export function selfDeletionRefusal(account: { hasProfile: boolean; isTeam: boolean; disabled: boolean }): string | null {
  if (account.isTeam) return "Un compte de l’équipe ne se supprime pas depuis l’espace membre.";
  if (!account.hasProfile) return "Ce compte n’a pas de fiche membre.";
  if (account.disabled) return "Ce compte est déjà fermé.";
  return null;
}

/** Fiche anonymisée (anonymize_member, migration 0036) : plus rien à effacer. */
export function isAnonymized(p: { full_name: string | null; email: string | null }): boolean {
  return p.full_name === "Membre supprimé" && !p.email;
}

/** Demandes d'exemple du compte de démonstration, datées par rapport au jour donné (AAAA-MM-JJ, Paris). */
export function demoRequests(today: string): Array<{ category: string; status: string; title: string; description: string; scheduled_date: string | null; scheduled_time: string | null; guests: number | null }> {
  const shift = (days: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  return [
    { category: "Tables", status: "Confirmée", title: "Dîner pour quatre", description: "Une table calme, plutôt en terrasse chauffée.", scheduled_date: shift(5), scheduled_time: "20:30", guests: 4 },
    { category: "Transferts", status: "Nouvelle", title: "Transfert vers l’aéroport Charles-de-Gaulle", description: "Départ du 8e arrondissement, deux valises.", scheduled_date: shift(12), scheduled_time: "07:15", guests: 2 },
    { category: "Séjours", status: "Terminée", title: "Week-end à Deauville", description: "Deux nuits, chambre avec vue sur la mer.", scheduled_date: shift(-20), scheduled_time: null, guests: 2 },
  ];
}
