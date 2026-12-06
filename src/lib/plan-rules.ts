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

/**
 * Ligne WhatsApp des joueurs du Paris Basketball pour joindre leur concierge (Sasha, 6 décembre) :
 * proposée d'office comme WhatsApp du concierge attribué quand l'équipe choisit la formule Club.
 */
export const CLUB_CONCIERGE_WHATSAPP = "+33 7 75 72 53 55";

/** Changement de formule dans un formulaire équipe : en Club, le WhatsApp vide reçoit la ligne des joueurs. */
export function withPlan<T extends { plan: string; conciergeWhatsapp: string }>(form: T, plan: string): T {
  return { ...form, plan, conciergeWhatsapp: plan === "Club" && !form.conciergeWhatsapp.trim() ? CLUB_CONCIERGE_WHATSAPP : form.conciergeWhatsapp };
}
