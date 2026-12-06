import { expect, test } from "bun:test";
import { hasAssignedConcierge, isClubPaid, MEMBER_PLANS } from "./plan-rules";
import { commissionRate } from "./billing-rules";
import { CLICKUP } from "./clickup-rules";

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
