/**
 * Formules des membres (décision de Sasha, 6 décembre) : Essentiel, Signature et Club.
 * Club : l'adhésion est prise en charge par le club partenaire (aucun prélèvement au membre), aucune commission
 * sur les prestations que le membre règle lui-même, et un concierge attribué obligatoire, comme Signature.
 * Règles pures, partagées serveur et écran, testées dans plan-rules.test.ts.
 */
export const MEMBER_PLANS = ["Essentiel", "Signature", "Club"] as const;
export type MemberPlan = (typeof MEMBER_PLANS)[number];

/** Formules dont la fiche porte toujours un concierge attribué (nom et WhatsApp). */
export function hasAssignedConcierge(plan: string | null | undefined): boolean {
  return plan === "Signature" || plan === "Club";
}

/** Adhésion payée par le club : ni prélèvement automatique, ni facture d'abonnement au membre. */
export function isClubPaid(plan: string | null | undefined): boolean {
  return plan === "Club";
}
