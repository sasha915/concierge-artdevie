import { expect, test } from "bun:test";
import { canSeePhoto, PHOTO_PASS_SECONDS, photoUrl, photoVersion, readPhotoPass, signPhotoPass, type PhotoViewer } from "./photo-pass-rules";

const me = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const now = 1_800_000_000_000;
const member: PhotoViewer = { userId: me, enabled: true, team: false, admin: false, gate: false };

test("laissez-passer photo : lu avec la bonne clé jusqu'à l'échéance, refusé s'il est modifié", () => {
  const pass = signPhotoPass(me, "cle", now);
  expect(readPhotoPass(pass, "cle", now)?.userId).toBe(me);
  expect(readPhotoPass(pass, "cle", now + PHOTO_PASS_SECONDS * 1000 + 1)).toBeNull();
  expect(readPhotoPass(pass, "autre", now)).toBeNull();
  const [, mac] = pass.split(".");
  expect(readPhotoPass(`${signPhotoPass(other, "cle", now).split(".")[0]}.${mac}`, "cle", now)).toBeNull();
  expect(readPhotoPass(null, "cle", now)).toBeNull();
});

test("photos : un compte désactivé ou sans fiche ne voit plus rien, même avec un laissez-passer valable", () => {
  const off = { ...member, enabled: false };
  expect(canSeePhoto("adresse", off, {})).toBe(false);
  expect(canSeePhoto("experience", off, {})).toBe(false);
  expect(canSeePhoto("offre", off, { published: true, current: true })).toBe(false);
  expect(canSeePhoto("profil", off, { ownerId: me })).toBe(false);
  expect(canSeePhoto("profil", { ...off, team: true, admin: true, gate: true }, { ownerId: other })).toBe(false);
});

test("photos : le carnet pour tout compte actif, les offres seulement publiées et en cours", () => {
  expect(canSeePhoto("adresse", member, {})).toBe(true);
  expect(canSeePhoto("experience", member, {})).toBe(true);
  expect(canSeePhoto("offre", member, { published: true, current: true })).toBe(true);
  expect(canSeePhoto("offre", member, { published: false, current: true })).toBe(false);
  expect(canSeePhoto("offre", member, { published: true, current: false })).toBe(false);
});

test("photos : offres non publiées pour un administrateur, espace équipe ouvert seulement", () => {
  const admin = { ...member, team: true, admin: true, gate: true };
  expect(canSeePhoto("offre", admin, { published: false, current: false })).toBe(true);
  expect(canSeePhoto("offre", { ...admin, gate: false }, { published: false, current: true })).toBe(false);
  expect(canSeePhoto("offre", { ...admin, admin: false }, { published: false, current: true })).toBe(false);
});

test("photos de profil : la sienne, ou celles des autres pour l'équipe dans l'espace équipe ouvert", () => {
  expect(canSeePhoto("profil", member, { ownerId: me })).toBe(true);
  expect(canSeePhoto("profil", member, { ownerId: other })).toBe(false);
  expect(canSeePhoto("profil", { ...member, team: true, gate: true }, { ownerId: other })).toBe(true);
  expect(canSeePhoto("profil", { ...member, team: true, gate: false }, { ownerId: other })).toBe(false);
});

test("adresse d'image : aucune sans photo ni laissez-passer, et elle change quand la photo change", () => {
  expect(photoUrl("adresse", other, null, "p")).toBeNull();
  expect(photoUrl("adresse", other, "a/b.jpg", null)).toBeNull();
  expect(photoUrl("adresse", other, "a/b.jpg", "x.y")).toBe(`/api/public/photo?k=adresse&id=${other}&v=${photoVersion("a/b.jpg")}&p=x.y`);
  expect(photoVersion("a/b.jpg")).not.toBe(photoVersion("a/c.jpg"));
});
