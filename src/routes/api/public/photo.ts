import { createFileRoute } from "@tanstack/react-router";
import { isPhotoKind, isUuid } from "@/lib/photo-pass-rules";

/**
 * Photos du carnet, des offres et des profils (29 décembre). L'image n'est plus servie par un lien direct vers l'espace
 * de stockage : le navigateur passe ici, et le droit du compte (actif, rôle, fiche demandée) est relu en base à chaque
 * consultation. Le cache du navigateur redemande toujours l'accord du serveur avant de réafficher une image.
 */
const HEADERS = { "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const refused = () => new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/public/photo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const q = new URL(request.url).searchParams;
        const kind = q.get("k");
        const id = q.get("id");
        if (!isPhotoKind(kind) || !isUuid(id)) return refused();
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { photoForRequest } = await import("@/lib/photo.server");
        const { isAdminUnlocked } = await import("@/lib/admin-gate.server");
        const file = await photoForRequest(supabaseAdmin, { pass: q.get("p"), kind, id }, (userId) => isAdminUnlocked(userId));
        if (!file) return refused();
        if (request.headers.get("if-none-match") === file.etag) return new Response(null, { status: 304, headers: { ...HEADERS, ETag: file.etag } });
        const { data: blob, error } = await supabaseAdmin.storage.from(file.bucket).download(file.path);
        if (error || !blob) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
        const type = blob.type.startsWith("image/") && blob.type !== "image/svg+xml" ? blob.type : "application/octet-stream";
        return new Response(blob, { status: 200, headers: { ...HEADERS, "Content-Type": type, ETag: file.etag } });
      },
    },
  },
});
