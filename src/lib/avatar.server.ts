import { avatarPath, avatarProblem } from "./avatar-rules";
import { photoUrl } from "./photo-pass-rules";
import { issuePhotoPass } from "./photo.server";

const BUCKET = "avatars";

type Result = { ok: true } | { ok: false; reason: string };

/** Enregistre la photo d'un compte, puis efface l'ancienne. */
export async function storeAvatar(admin: any, userId: string, file: File): Promise<Result> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const problem = avatarProblem(bytes);
  if (problem) return { ok: false, reason: problem };
  const { data: profile } = await admin.from("profiles").select("avatar_path").eq("id", userId).maybeSingle();
  if (!profile) return { ok: false, reason: "Compte introuvable." };
  const path = avatarPath(userId);
  const { error: uploadError } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: false });
  if (uploadError) return { ok: false, reason: "L’envoi de la photo a échoué." };
  const { error } = await admin.from("profiles").update({ avatar_path: path }).eq("id", userId);
  if (error) {
    await admin.storage.from(BUCKET).remove([path]);
    return { ok: false, reason: "La photo n’a pas pu être enregistrée." };
  }
  if (profile.avatar_path) await admin.storage.from(BUCKET).remove([profile.avatar_path]);
  return { ok: true };
}

/** Retire la photo d'un compte : la fiche d'abord, puis tous les fichiers de son dossier. */
export async function clearAvatar(admin: any, userId: string): Promise<Result> {
  const { error } = await admin.from("profiles").update({ avatar_path: null }).eq("id", userId);
  if (error) return { ok: false, reason: "La photo n’a pas pu être retirée." };
  const { data: files } = await admin.storage.from(BUCKET).list(userId, { limit: 100 });
  const paths = (files ?? []).map((f: { name: string }) => `${userId}/${f.name}`);
  if (paths.length) {
    const { error: removeError } = await admin.storage.from(BUCKET).remove(paths);
    if (removeError) return { ok: false, reason: "La photo est retirée de la fiche, mais le fichier n’a pas pu être effacé." };
  }
  return { ok: true };
}

/**
 * Adresses des photos des comptes demandés, par identifiant, pour le compte qui regarde (viewerId).
 * Aucun lien direct vers le stockage : l'image passe par l'application, qui relit le droit à chaque consultation.
 */
export async function avatarUrls(admin: any, userIds: string[], viewerId: string): Promise<Record<string, string>> {
  const ids = [...new Set(userIds)].slice(0, 500);
  if (!ids.length) return {};
  const { data: rows } = await admin.from("profiles").select("id, avatar_path").in("id", ids).not("avatar_path", "is", null);
  if (!rows?.length) return {};
  const pass = issuePhotoPass(viewerId);
  const out: Record<string, string> = {};
  for (const r of rows as Array<{ id: string; avatar_path: string }>) {
    const url = photoUrl("profil", r.id, r.avatar_path, pass);
    if (url) out[r.id] = url;
  }
  return out;
}
