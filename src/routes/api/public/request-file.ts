import { createFileRoute } from "@tanstack/react-router";
import { attachmentHeader } from "@/lib/file-ticket-rules";

/**
 * Téléchargement d'un document de demande (29 décembre). Le navigateur arrive ici avec un ticket signé d'une minute,
 * remis par une fonction qui a déjà vérifié la session ; le droit d'accès est relu en base avant de servir le fichier,
 * si bien qu'un accès retiré est coupé aussitôt. Aucun lien direct vers l'espace de stockage n'est plus remis.
 */
const refused = () => new Response("Ce lien de téléchargement n’est plus valable.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/public/request-file")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("t");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { fileForTicket } = await import("@/lib/file-ticket.server");
        const file = await fileForTicket(supabaseAdmin, token);
        if (!file) return refused();
        const { data: blob, error } = await supabaseAdmin.storage.from("request-files").download(file.path);
        if (error || !blob) return new Response("Le document n’a pas pu être lu.", { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
        return new Response(blob, {
          status: 200,
          headers: {
            "Content-Type": file.mime,
            "Content-Disposition": attachmentHeader(file.name),
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
          },
        });
      },
    },
  },
});
