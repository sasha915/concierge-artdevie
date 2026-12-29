// Fermeture d'un compte membre : par un administrateur (setMemberDisabled) ou par le membre lui-même
// (deleteMyAccount, 29 décembre). Côté serveur uniquement.

/** Ferme les sessions d'un compte désactivé ; un échec est journalisé sans bloquer (l'accès aux données est déjà coupé). */
export async function revokeSessions(admin: any, userId: string) {
  const { error } = await admin.rpc("revoke_user_sessions", { _user_id: userId });
  if (error) console.error("[revokeSessions] sessions non fermées", userId, error.message);
}

/** Abonnement Mollie réel d'un membre (la réservation « en_cours: » n'en est pas un). */
export async function memberSubscription(admin: any, memberId: string): Promise<{ customerId: string; subscriptionId: string } | null> {
  const { data: p } = await admin.from("profiles").select("mollie_customer_id, mollie_subscription_id").eq("id", memberId).maybeSingle();
  const sub = p?.mollie_subscription_id as string | null | undefined;
  if (!p?.mollie_customer_id || !sub || sub.startsWith("en_cours:")) return null;
  return { customerId: p.mollie_customer_id as string, subscriptionId: sub };
}

type Result = { ok: true } | { ok: false; reason: string };

/**
 * Désactive un compte : le prélèvement automatique est arrêté chez Mollie avant tout le reste, puis la connexion est
 * bloquée, la fiche marquée désactivée et les sessions ouvertes fermées.
 */
export async function disableAccount(admin: any, id: string): Promise<Result> {
  const sub = await memberSubscription(admin, id);
  if (sub) {
    try {
      const { mollie } = await import("./mollie.server");
      await mollie(`/customers/${sub.customerId}/subscriptions/${sub.subscriptionId}`, { method: "DELETE" });
    } catch (err) {
      if (!String(err).includes("Mollie 404") && !String(err).includes("Mollie 422")) {
        console.error("[disableAccount] abonnement Mollie non arrêté", err);
        return { ok: false, reason: "Le prélèvement automatique n’a pas pu être arrêté ; le compte n’a pas été désactivé." };
      }
    }
    await admin.from("profiles").update({ mollie_subscription_id: null }).eq("id", id);
  } else {
    // Abonnement en cours de création (« en_cours: ») ou non enregistré : tout abonnement actif du membre chez Mollie est arrêté.
    const { data: p } = await admin.from("profiles").select("mollie_customer_id").eq("id", id).maybeSingle();
    if (p?.mollie_customer_id) {
      try {
        const { mollie, mollieKey } = await import("./mollie.server");
        if (mollieKey()) {
          const list = await mollie<{ _embedded?: { subscriptions?: Array<{ id: string; status: string }> } }>(`/customers/${p.mollie_customer_id}/subscriptions?limit=50`);
          for (const s of list._embedded?.subscriptions ?? []) {
            if (s.status === "active" || s.status === "pending") await mollie(`/customers/${p.mollie_customer_id}/subscriptions/${s.id}`, { method: "DELETE" });
          }
        }
      } catch (err) {
        console.error("[disableAccount] abonnements Mollie non vérifiés", err);
        return { ok: false, reason: "Le prélèvement automatique n’a pas pu être vérifié chez Mollie ; le compte n’a pas été désactivé." };
      }
      await admin.from("profiles").update({ mollie_subscription_id: null }).eq("id", id);
    }
  }
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  if (error) return { ok: false, reason: "L’opération a échoué." };
  const { error: profileError } = await admin.from("profiles").update({ disabled_at: new Date().toISOString() }).eq("id", id);
  if (profileError) {
    // La fiche et la connexion doivent dire la même chose : on revient à l'état précédent.
    await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
    return { ok: false, reason: "L’opération a échoué ; rien n’a été modifié." };
  }
  // Sessions ouvertes fermées sur-le-champ ; les règles d'accès (account_enabled) coupent aussi un jeton encore valide.
  await revokeSessions(admin, id);
  return { ok: true };
}

/** Compte de démonstration (migration 0054) : ni alerte WhatsApp ni envoi ClickUp. Sans la colonne : non. */
export async function isDemoAccount(admin: any, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await admin.from("profiles").select("is_demo").eq("id", userId).maybeSingle();
  return !error && data?.is_demo === true;
}
