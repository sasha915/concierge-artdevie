// Téléchargement des documents d'une demande : ticket d'une minute, droit revérifié à l'usage. Côté serveur uniquement.
import { createHash } from "node:crypto";
import { readFileTicket, signFileTicket, type FileTicketKind } from "./file-ticket-rules";

function ticketKey(): string {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Configuration serveur incomplète.");
  return createHash("sha256").update(`art-de-vie:document:${secret}`).digest("hex");
}

/** Adresse de téléchargement à remettre au navigateur, une fois le droit vérifié par la fonction appelante. */
export function fileDownloadPath(kind: FileTicketKind, userId: string, fileId: string): string {
  return `/api/public/request-file?t=${encodeURIComponent(signFileTicket({ kind, userId, fileId }, ticketKey(), Date.now()))}`;
}

/**
 * Document à servir pour un ticket, ou null. Le droit est relu en base à chaque téléchargement :
 * un compte désactivé, un proche retiré ou un collègue sorti de l'équipe n'obtient plus rien, même avec un lien récent.
 */
export async function fileForTicket(admin: any, token: string | null): Promise<{ path: string; name: string; mime: string } | null> {
  const ticket = readFileTicket(token, ticketKey(), Date.now());
  if (!ticket) return null;
  const { data: file } = await admin.from("request_files").select("path, name, mime, request_id, visible_to_member").eq("id", ticket.fileId).maybeSingle();
  if (!file) return null;
  const found = { path: file.path as string, name: file.name as string, mime: (file.mime as string) || "application/octet-stream" };

  if (ticket.kind === "equipe") {
    const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", ticket.userId).in("role", ["admin", "concierge"]);
    if (!roles?.length) return null;
    const { data: profile } = await admin.from("profiles").select("disabled_at").eq("id", ticket.userId).maybeSingle();
    return profile?.disabled_at ? null : found;
  }

  if (!file.visible_to_member) return null;
  if (ticket.kind === "membre") {
    const { data: profile } = await admin.from("profiles").select("disabled_at").eq("id", ticket.userId).maybeSingle();
    if (!profile || profile.disabled_at) return null;
    const { data: request } = await admin.from("requests").select("id").eq("id", file.request_id).eq("user_id", ticket.userId).maybeSingle();
    return request ? found : null;
  }

  const { delegationOf } = await import("./delegates.server");
  const delegation = await delegationOf(admin, ticket.userId);
  if (!delegation) return null;
  const { data: request } = await admin.from("requests").select("id").eq("id", file.request_id).eq("delegate_record", delegation.id).maybeSingle();
  return request ? found : null;
}
