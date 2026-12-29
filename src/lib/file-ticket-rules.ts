/**
 * Téléchargement des documents d'une demande (29 décembre) : règles pures du ticket, testées.
 * Le lien remis au navigateur ne donne plus accès au fichier par lui-même : il porte un ticket signé d'une minute
 * (qui, quel document, à quel titre), et le droit d'accès est revérifié en base au moment du téléchargement.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const FILE_TICKET_SECONDS = 60;
export const FILE_TICKET_KINDS = ["membre", "proche", "equipe"] as const;
export type FileTicketKind = (typeof FILE_TICKET_KINDS)[number];
export type FileTicket = { kind: FileTicketKind; userId: string; fileId: string; expiresAt: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sign = (payload: string, key: string) => createHmac("sha256", key).update(payload, "utf8").digest("hex");

export function signFileTicket(ticket: Omit<FileTicket, "expiresAt">, key: string, nowMs: number): string {
  const payload = Buffer.from(JSON.stringify({ k: ticket.kind, u: ticket.userId, f: ticket.fileId, e: nowMs + FILE_TICKET_SECONDS * 1000 }), "utf8").toString("base64url");
  return `${payload}.${sign(payload, key)}`;
}

/** Ticket lu seulement si la signature est exacte et l'échéance non dépassée ; sinon null. */
export function readFileTicket(token: string | null | undefined, key: string, nowMs: number): FileTicket | null {
  if (!token || !key || token.length > 600) return null;
  const [payload, mac, extra] = token.split(".");
  if (!payload || !mac || extra !== undefined) return null;
  const a = Buffer.from(sign(payload, key), "utf8");
  const b = Buffer.from(mac, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const v = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { k?: unknown; u?: unknown; f?: unknown; e?: unknown };
    if (typeof v.k !== "string" || !(FILE_TICKET_KINDS as readonly string[]).includes(v.k)) return null;
    if (typeof v.u !== "string" || !UUID.test(v.u) || typeof v.f !== "string" || !UUID.test(v.f)) return null;
    if (typeof v.e !== "number" || v.e < nowMs) return null;
    return { kind: v.k as FileTicketKind, userId: v.u, fileId: v.f, expiresAt: v.e };
  } catch {
    return null;
  }
}

/** En-tête de téléchargement : toujours en pièce jointe, nom d'origine conservé (accents compris). */
export function attachmentHeader(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "document";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name || "document")}`;
}
