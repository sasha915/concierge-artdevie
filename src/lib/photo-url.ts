/**
 * Adresses des photos (29 décembre) : la partie sans cryptographie des règles photo, chargée aussi dans le navigateur
 * (adv-queries). La signature et la lecture du laissez-passer restent dans photo-pass-rules.ts, côté serveur.
 */
export const PHOTO_KINDS = ["adresse", "experience", "offre", "profil"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const isPhotoKind = (v: unknown): v is PhotoKind => typeof v === "string" && (PHOTO_KINDS as readonly string[]).includes(v);

/** Empreinte courte d'un fichier : change l'adresse de l'image quand la photo change, et sert de repère de cache. */
export function photoVersion(source: string): string {
  let h = 5381;
  for (let i = 0; i < source.length; i++) h = ((h << 5) + h + source.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Adresse d'une image à mettre dans la page ; null sans photo ou sans laissez-passer. */
export function photoUrl(kind: PhotoKind, id: string, path: string | null | undefined, pass: string | null | undefined): string | null {
  if (!path || !pass) return null;
  return `/api/public/photo?k=${kind}&id=${encodeURIComponent(id)}&v=${photoVersion(path)}&p=${encodeURIComponent(pass)}`;
}
