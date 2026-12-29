/**
 * Photos du carnet, des offres et des profils (29 décembre) : règles pures, testées.
 * Plus aucun lien direct vers l'espace de stockage : chaque image passe par /api/public/photo avec un laissez-passer
 * signé qui dit seulement « qui regarde ». Le droit de voir la photo est relu en base à chaque consultation,
 * si bien qu'un compte désactivé ou sorti de l'équipe ne voit plus rien, même avec une adresse d'image récente.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const PHOTO_PASS_SECONDS = 6 * 60 * 60;
export const PHOTO_KINDS = ["adresse", "experience", "offre", "profil"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const isPhotoKind = (v: unknown): v is PhotoKind => typeof v === "string" && (PHOTO_KINDS as readonly string[]).includes(v);

const sign = (payload: string, key: string) => createHmac("sha256", key).update(payload, "utf8").digest("hex");

export function signPhotoPass(userId: string, key: string, nowMs: number): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, e: nowMs + PHOTO_PASS_SECONDS * 1000 }), "utf8").toString("base64url");
  return `${payload}.${sign(payload, key)}`;
}

/** Compte désigné par le laissez-passer, si la signature est exacte et l'échéance non dépassée ; sinon null. */
export function readPhotoPass(pass: string | null | undefined, key: string, nowMs: number): { userId: string; expiresAt: number } | null {
  if (!pass || !key || pass.length > 400) return null;
  const [payload, mac, extra] = pass.split(".");
  if (!payload || !mac || extra !== undefined) return null;
  const a = Buffer.from(sign(payload, key), "utf8");
  const b = Buffer.from(mac, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const v = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { u?: unknown; e?: unknown };
    if (!isUuid(v.u) || typeof v.e !== "number" || v.e < nowMs) return null;
    return { userId: v.u, expiresAt: v.e };
  } catch {
    return null;
  }
}

export type PhotoViewer = {
  userId: string;
  /** Fiche existante et non désactivée. */
  enabled: boolean;
  team: boolean;
  admin: boolean;
  /** Espace équipe déverrouillé dans ce navigateur, pour ce compte. */
  gate: boolean;
};
export type PhotoTarget = { ownerId?: string; published?: boolean; current?: boolean };

/**
 * Qui voit quoi :
 * - carnet (adresses, expériences) : tout compte actif ;
 * - offre : tout compte actif si elle est publiée et en cours, sinon un administrateur dans l'espace équipe ouvert ;
 * - photo de profil : son propre compte, ou l'équipe dans l'espace équipe ouvert.
 */
export function canSeePhoto(kind: PhotoKind, viewer: PhotoViewer, target: PhotoTarget): boolean {
  if (!viewer.enabled) return false;
  if (kind === "adresse" || kind === "experience") return true;
  if (kind === "offre") return (target.published === true && target.current === true) || (viewer.admin && viewer.gate);
  return target.ownerId === viewer.userId || (viewer.team && viewer.gate);
}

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
