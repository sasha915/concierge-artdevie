import { createFileRoute } from "@tanstack/react-router";
import { isCarnetEvent, validClickupSignature } from "@/lib/carnet-webhook-rules";

/**
 * Copie immédiate du carnet (6 décembre) : ClickUp appelle cette adresse à chaque modification d'une tâche du dossier
 * Carnet. On vérifie la signature, puis on note seulement qu'une copie est à faire ; la tâche planifiée
 * art-de-vie-carnet-immediat la lance dans la minute (plusieurs changements rapprochés ne donnent qu'une copie).
 */
export const Route = createFileRoute("/api/public/carnet-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const admin = supabaseAdmin as any;
        const { data: hook } = await admin.from("carnet_webhook").select("secret").eq("id", 1).maybeSingle();
        if (!validClickupSignature(raw, request.headers.get("x-signature"), hook?.secret ?? null)) {
          return new Response(null, { status: 401 });
        }
        let event: unknown = null;
        try { event = (JSON.parse(raw) as { event?: unknown }).event; } catch { /* corps illisible : ignoré */ }
        if (isCarnetEvent(event)) {
          const now = new Date().toISOString();
          await admin.from("carnet_webhook").update({ last_event_at: now }).eq("id", 1);
          await admin.from("carnet_webhook").update({ pending_since: now }).eq("id", 1).is("pending_since", null);
        }
        return new Response(null, { status: 200 });
      },
    },
  },
});
