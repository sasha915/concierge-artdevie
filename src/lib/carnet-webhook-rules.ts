/**
 * Copie immédiate du carnet (6 décembre) : règles pures du webhook ClickUp, testées.
 * ClickUp signe chaque appel : en-tête X-Signature = HMAC-SHA256 (hexadécimal) du corps brut, avec le secret du webhook.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Événements ClickUp qui peuvent changer ce que voient les membres. */
export const CARNET_WEBHOOK_EVENTS = ["taskCreated", "taskUpdated", "taskDeleted", "taskStatusUpdated", "taskMoved"] as const;

export function validClickupSignature(rawBody: string, signature: string | null | undefined, secret: string | null | undefined): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Un événement compte s'il fait partie de la liste suivie (ClickUp envoie aussi des pings de test). */
export function isCarnetEvent(event: unknown): boolean {
  return typeof event === "string" && (CARNET_WEBHOOK_EVENTS as readonly string[]).includes(event);
}
