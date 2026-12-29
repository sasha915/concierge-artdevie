import { expect, test } from "bun:test";
import { demoRequests, isAnonymized, selfDeletionRefusal } from "./account-rules";

test("suppression du compte : réservée à un membre actif", () => {
  expect(selfDeletionRefusal({ hasProfile: true, isTeam: false, disabled: false })).toBeNull();
  expect(selfDeletionRefusal({ hasProfile: true, isTeam: true, disabled: false })).toContain("équipe");
  expect(selfDeletionRefusal({ hasProfile: false, isTeam: false, disabled: false })).not.toBeNull();
  expect(selfDeletionRefusal({ hasProfile: true, isTeam: false, disabled: true })).toContain("déjà fermé");
});

test("fiche anonymisée reconnue", () => {
  expect(isAnonymized({ full_name: "Membre supprimé", email: null })).toBe(true);
  expect(isAnonymized({ full_name: "Membre supprimé", email: "a@b.fr" })).toBe(false);
  expect(isAnonymized({ full_name: "Jean", email: null })).toBe(false);
});

test("compte de démonstration : trois demandes datées autour du jour donné", () => {
  const list = demoRequests("2026-12-29");
  expect(list.map((r) => r.status)).toEqual(["Confirmée", "Nouvelle", "Terminée"]);
  expect(list[0]!.scheduled_date).toBe("2027-01-03");
  expect(list[2]!.scheduled_date).toBe("2026-12-09");
});
