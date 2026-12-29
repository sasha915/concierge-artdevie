// Photos du carnet, des offres et des profils : laissez-passer et relecture du droit à chaque consultation. Côté serveur uniquement.
import { createHash } from "node:crypto";
import { todayParis } from "./billing-webhook-rules";
import { isOfferCurrent } from "./carnet-rules";
import { canSeePhoto, photoVersion, readPhotoPass, signPhotoPass, type PhotoKind } from "./photo-pass-rules";

function passKey(): string {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Configuration serveur incomplète.");
  return createHash("sha256").update(`art-de-vie:photo:${secret}`).digest("hex");
}

/** Laissez-passer du compte connecté : il ne donne aucun droit par lui-même, il dit seulement qui regarde. */
export function issuePhotoPass(userId: string): string {
  return signPhotoPass(userId, passKey(), Date.now());
}

export type PhotoFile = { bucket: string; path: string; etag: string };

/**
 * Fichier à servir, ou null. Tout est relu en base : le compte (actif, rôle), la fiche demandée et, pour ce qui est
 * réservé à l'équipe, l'ouverture de l'espace équipe dans ce navigateur (gateOpen).
 */
export async function photoForRequest(
  admin: any,
  input: { pass: string | null; kind: PhotoKind; id: string },
  gateOpen: (userId: string) => Promise<boolean>,
): Promise<PhotoFile | null> {
  const pass = readPhotoPass(input.pass, passKey(), Date.now());
  if (!pass) return null;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    admin.from("profiles").select("id, disabled_at").eq("id", pass.userId).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", pass.userId),
  ]);
  const roleNames = ((roles ?? []) as Array<{ role: string }>).map((r) => r.role);
  const team = roleNames.includes("admin") || roleNames.includes("concierge");
  const enabled = !!profile && !profile.disabled_at;
  if (!enabled) return null;
  const viewer = { userId: pass.userId, enabled, team, admin: roleNames.includes("admin"), gate: team ? await gateOpen(pass.userId).catch(() => false) : false };

  let found: { bucket: string; path: string | null; source: string | null; target: { ownerId?: string; published?: boolean; current?: boolean } } | null = null;
  if (input.kind === "adresse" || input.kind === "experience") {
    const { data } = await admin.from(input.kind === "adresse" ? "addresses" : "experiences").select("photo_path, photo_source").eq("id", input.id).maybeSingle();
    if (data) found = { bucket: "address-photos", path: data.photo_path, source: data.photo_source, target: {} };
  } else if (input.kind === "offre") {
    const { data } = await admin.from("offers").select("image_url, photo_source, published, ends_on").eq("id", input.id).maybeSingle();
    if (data) found = { bucket: "offer-images", path: data.image_url, source: data.photo_source, target: { published: data.published === true, current: isOfferCurrent(data, todayParis()) } };
  } else {
    const { data } = await admin.from("profiles").select("id, avatar_path").eq("id", input.id).maybeSingle();
    if (data) found = { bucket: "avatars", path: data.avatar_path, source: null, target: { ownerId: data.id } };
  }
  if (!found?.path || !canSeePhoto(input.kind, viewer, found.target)) return null;
  return { bucket: found.bucket, path: found.path, etag: `"${photoVersion(`${found.path}|${found.source ?? ""}`)}"` };
}
