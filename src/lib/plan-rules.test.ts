import { expect, test } from "bun:test";
import { CLUB_CONCIERGE_WHATSAPP, hasAssignedConcierge, isClubPaid, MEMBER_PLANS, withPlan } from "./plan-rules";
import { commissionRate } from "./billing-rules";
import { CLICKUP } from "./clickup-rules";
import { REQUEST_CATEGORIES } from "./request-categories";

test("formule Club : concierge attribué, adhésion prise en charge, aucune commission", () => {
  expect(MEMBER_PLANS).toContain("Club");
  expect(hasAssignedConcierge("Club")).toBe(true);
  expect(hasAssignedConcierge("Signature")).toBe(true);
  expect(hasAssignedConcierge("Essentiel")).toBe(false);
  expect(hasAssignedConcierge(null)).toBe(false);
  expect(isClubPaid("Club")).toBe(true);
  expect(isClubPaid("Essentiel")).toBe(false);
  expect(commissionRate("Club")).toBe(0);
  expect(commissionRate("Essentiel")).toBe(0.1);
});

test("chaque formule a son option ClickUp « Formule abonnement »", () => {
  for (const plan of MEMBER_PLANS) expect(CLICKUP.options.formule[plan]).toBeTruthy();
});

test("formule Club : la ligne des joueurs est proposée, sans écraser un numéro saisi", () => {
  const form = { plan: "Essentiel", conciergeWhatsapp: "" };
  expect(withPlan(form, "Club").conciergeWhatsapp).toBe(CLUB_CONCIERGE_WHATSAPP);
  expect(withPlan({ ...form, conciergeWhatsapp: "+33 6 00 00 00 00" }, "Club").conciergeWhatsapp).toBe("+33 6 00 00 00 00");
  expect(withPlan(form, "Signature").conciergeWhatsapp).toBe("");
  expect(CLUB_CONCIERGE_WHATSAPP.replace(/[^0-9]/g, "").length).toBeGreaterThanOrEqual(8);
});

test("chaque catégorie de demande a son propre type de prestation dans ClickUp", () => {
  const ids = REQUEST_CATEGORIES.map((c) => CLICKUP.options.typePrestation[c]);
  expect(ids.every(Boolean)).toBe(true);
  expect(new Set(ids).size).toBe(REQUEST_CATEGORIES.length);
});
