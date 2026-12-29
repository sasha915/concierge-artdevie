import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Laissez-passer du compte connecté pour afficher les photos du carnet et des offres.
 * Il ne donne aucun droit par lui-même : chaque image relit le droit du compte en base au moment où elle est demandée.
 */
export const getPhotoPass = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ pass: string }> => {
    const { issuePhotoPass } = await import("./photo.server");
    return { pass: issuePhotoPass(context.userId) };
  });
