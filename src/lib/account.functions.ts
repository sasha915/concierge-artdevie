import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Suppression du compte par le membre (29 décembre ; exigence d'Apple et de Google pour les applications mobiles).
 * Le compte est fermé sur-le-champ (prélèvement Mollie arrêté, connexion bloquée, sessions fermées) et la demande
 * apparaît dans « À surveiller » : l'équipe anonymise la fiche sous ERASURE_DAYS jours ; les factures sont conservées.
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { selfDeletionRefusal } = await import("./account-rules");
    const [{ data: profile }, { data: roles }] = await Promise.all([
      admin.from("profiles").select("id, disabled_at").eq("id", context.userId).maybeSingle(),
      admin.from("user_roles").select("role").eq("user_id", context.userId).in("role", ["admin", "concierge"]),
    ]);
    const refusal = selfDeletionRefusal({ hasProfile: !!profile, isTeam: !!roles?.length, disabled: !!profile?.disabled_at });
    if (refusal) return { ok: false as const, reason: refusal };
    // Demande notée avant la fermeture : si elle échoue, rien n'est fermé et le membre peut réessayer.
    const { error: markError } = await admin.from("profiles").update({ deletion_requested_at: new Date().toISOString() }).eq("id", context.userId);
    if (markError) return { ok: false as const, reason: "Votre demande n’a pas pu être enregistrée. Réessayez dans un instant." };
    const { disableAccount } = await import("./account.server");
    const closed = await disableAccount(admin, context.userId);
    if (!closed.ok) {
      await admin.from("profiles").update({ deletion_requested_at: null }).eq("id", context.userId);
      return { ok: false as const, reason: "Votre compte n’a pas pu être fermé. Réessayez dans un instant ou écrivez-nous." };
    }
    return { ok: true as const };
  });
