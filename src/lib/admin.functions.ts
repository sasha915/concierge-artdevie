import { createServerFn } from "@tanstack/react-start";
import { carnetClient } from "./carnet-client";
import { REQUEST_CATEGORIES } from "./request-categories";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { REQUEST_IMAGE } from "@/lib/request-images";
import { exactLike } from "@/lib/delegate-rules";
import { trustedOrigin } from "@/lib/app-origin";
import { mollie, mollieKey, statusLabel, type MolliePayment } from "./mollie.server";
import { translate } from "@/lib/i18n";

type Ctx = { supabase: any; userId: string };

export type TeamRole = "admin" | "concierge";

/** Rôle d'équipe de l'appelant, vérifié avec sa propre session (RLS : il lit ses propres rôles). */
async function teamRoleOf(context: Ctx): Promise<TeamRole | null> {
  const { data, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (error) return null;
  const roles = (data ?? []).map((r: { role: string }) => r.role);
  return roles.includes("admin") ? "admin" : roles.includes("concierge") ? "concierge" : null;
}

async function unlockedAdminClient(userId: string) {
  const { requireAdminUnlocked } = await import("./admin-gate.server");
  await requireAdminUnlocked(userId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Administrateur ou concierge, session d'équipe déverrouillée. */
async function assertTeam(context: Ctx) {
  const role = await teamRoleOf(context);
  if (!role) throw new Error("Forbidden");
  return { admin: await unlockedAdminClient(context.userId), role };
}

/** Administrateur seul, session d'équipe déverrouillée. */
/** Ferme les sessions d'un compte désactivé ; un échec est journalisé sans bloquer (l'accès aux données est déjà coupé). */
async function revokeSessions(admin: any, userId: string) {
  const { error } = await admin.rpc("revoke_user_sessions", { _user_id: userId });
  if (error) console.error("[revokeSessions] sessions non fermées", userId, error.message);
}

async function assertAdmin(context: Ctx) {
  const role = await teamRoleOf(context);
  if (role !== "admin") throw new Error("Forbidden");
  return unlockedAdminClient(context.userId);
}

/**
 * Lit toutes les lignes d'une requête par pages de 1 000 (limite de l'API Supabase),
 * pour qu'aucune liste de l'équipe ne soit tronquée en silence.
 */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const size = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

/** Écrit une ligne d'historique ; un échec est journalisé sans bloquer l'action déjà faite. */
async function logEvent(admin: any, row: { request_id: string; actor_id: string | null; kind: string; detail: string | null }) {
  const { error } = await admin.from("request_events").insert(row);
  if (error) console.error("[historique] ligne non écrite", row.kind, error.message);
}

async function teamIds(admin: any): Promise<string[]> {
  const { data } = await admin.from("user_roles").select("user_id").in("role", ["admin", "concierge"]);
  return [...new Set((data ?? []).map((r: { user_id: string }) => r.user_id))] as string[];
}

function originOf(): string {
  return trustedOrigin(getRequest().headers.get("origin"));
}

/** Abonnement Mollie réel d'un membre (la réservation « en_cours: » n'en est pas un). */
async function memberSubscription(admin: any, memberId: string): Promise<{ customerId: string; subscriptionId: string } | null> {
  const { data: p } = await admin.from("profiles").select("mollie_customer_id, mollie_subscription_id").eq("id", memberId).maybeSingle();
  const sub = p?.mollie_subscription_id as string | null | undefined;
  if (!p?.mollie_customer_id || !sub || sub.startsWith("en_cours:")) return null;
  return { customerId: p.mollie_customer_id as string, subscriptionId: sub };
}

/**
 * Concierge attribué (décision de Sasha, 29 octobre) : obligatoire pour un membre Signature (nom et WhatsApp).
 * Pour les autres formules, le concierge est choisi à chaque demande : la fiche n'en porte pas.
 */
function signatureNeedsWhatsapp(v: { plan: string; conciergeReferent?: string | undefined; conciergeWhatsapp?: string | undefined }, ctx: z.RefinementCtx) {
  if (v.plan !== "Signature") return;
  if (!(v.conciergeReferent ?? "").trim()) ctx.addIssue({ code: "custom", path: ["conciergeReferent"], message: "Un membre Signature a toujours un concierge attribué : indiquez son nom." });
  if ((v.conciergeWhatsapp ?? "").replace(/[^0-9]/g, "").length < 8) ctx.addIssue({ code: "custom", path: ["conciergeWhatsapp"], message: "Indiquez le WhatsApp du concierge attribué au membre Signature." });
}

const memberFields = {
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  plan: z.enum(["Essentiel", "Signature"]),
  roleLabel: z.string().trim().max(60).optional().or(z.literal("")),
  conciergeReferent: z.string().trim().max(60).optional().or(z.literal("")),
  conciergeWhatsapp: z.string().trim().max(30).optional().or(z.literal("")),
};

export const listMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const [profiles, counts] = await Promise.all([
      fetchAll<Record<string, unknown>>((from, to) => admin.from("profiles").select("id, full_name, email, phone, plan, role_label, member_number, member_since, valid_until, disabled_at, concierge_referent, concierge_whatsapp").order("member_since", { ascending: false }).order("id").range(from, to)),
      fetchAll<{ user_id: string; requests_count: number; invoices_count: number }>((from, to) => admin.rpc("team_member_counts").order("user_id").range(from, to)),
    ]);
    const byMember = new Map(counts.map((c) => [c.user_id, c]));
    const team = await teamIds(admin);
    // Ni l'équipe actuelle, ni d'anciens collègues (comptes « Équipe Art de Vie ») : la liste ne montre que des membres.
    return profiles.filter((p) => !team.includes(p['id'] as string) && p['role_label'] !== "Équipe Art de Vie").map((p) => ({
      ...p,
      requests_count: byMember.get(p['id'] as string)?.requests_count ?? 0,
      invoices_count: role === "admin" ? byMember.get(p['id'] as string)?.invoices_count ?? 0 : 0,
    }));
  });

export const getMemberDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const [{ data: profile }, { data: requests }, { data: invoices }] = await Promise.all([
      admin.from("profiles").select("id, full_name, email, phone, plan, role_label, member_number, member_since, valid_until, disabled_at, concierge_referent, concierge_whatsapp, language, timezone, clickup_task_id").eq("id", data.id).maybeSingle(),
      admin.from("requests").select("id, category, status, title, description, scheduled_date, scheduled_time, concierge, image_key").eq("user_id", data.id).order("created_at", { ascending: false }),
      admin.from("invoices").select("id, number, kind, issued_on, amount_cents, status").eq("user_id", data.id).order("issued_on", { ascending: false }),
    ]);
    return { profile: profile ?? null, requests: requests ?? [], invoices: role === "admin" ? invoices ?? [] : [] };
  });

export const createMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ email: z.string().trim().email().max(160), ...memberFields }).superRefine(signatureNeedsWhatsapp).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const email = data.email.toLowerCase();
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      password: crypto.randomUUID() + crypto.randomUUID(),
      user_metadata: { full_name: data.fullName, phone: data.phone || null },
      // Seuls les comptes ouverts par l'équipe reçoivent un profil (trigger handle_new_member).
      app_metadata: { account_kind: "membre" },
    });
    if (error || !created.user) {
      const already = /already|exist|registered/i.test(error?.message ?? "");
      return { ok: false as const, reason: already ? "Cette adresse correspond déjà à un membre." : "La création du compte a échoué." };
    }
    const { data: saved, error: profileError } = await admin.from("profiles").update({
      full_name: data.fullName,
      phone: data.phone || null,
      plan: data.plan,
      role_label: data.roleLabel || `Membre ${data.plan}`,
      // Hors Signature, aucun concierge sur la fiche : il est choisi à chaque demande.
      concierge_referent: data.plan === "Signature" ? data.conciergeReferent || null : null,
      concierge_whatsapp: data.plan === "Signature" ? data.conciergeWhatsapp || null : null,
    }).eq("id", created.user.id).select("id").maybeSingle();
    if (profileError || !saved) {
      // Fiche incomplète : le compte est retiré pour ne pas laisser un membre à la formule par défaut.
      await admin.auth.admin.deleteUser(created.user.id);
      return { ok: false as const, reason: "La fiche du membre n’a pas pu être enregistrée ; rien n’a été créé." };
    }
    return { ok: true as const, id: created.user.id };
  });

export const updateMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), ...memberFields }).superRefine(signatureNeedsWhatsapp).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    // Changement de formule : le prélèvement automatique suit le nouveau tarif dès sa prochaine échéance.
    const { data: before } = await admin.from("profiles").select("plan").eq("id", data.id).maybeSingle();
    // Retour arrière chez Mollie si la fiche ne peut pas être enregistrée après l'ajustement du prélèvement.
    let undoMollie: (() => Promise<void>) | null = null;
    if (before && before.plan !== data.plan) {
      const sub = await memberSubscription(admin, data.id);
      if (sub) {
        const { data: plan } = await admin.from("membership_plans").select("name, price_cents, period").eq("name", data.plan).maybeSingle();
        if (!plan) return { ok: false as const, reason: "Le tarif de cette formule est introuvable." };
        try {
          const { mollie, webhookBase } = await import("./mollie.server");
          const { subscriptionInterval } = await import("./billing-webhook-rules");
          await mollie(`/customers/${sub.customerId}/subscriptions/${sub.subscriptionId}`, {
            method: "PATCH",
            body: JSON.stringify({ amount: { currency: "EUR", value: (plan.price_cents / 100).toFixed(2) }, interval: subscriptionInterval(plan.period), description: `Art de Vie — Formule ${plan.name}`, webhookUrl: `${webhookBase(getRequest())}/api/public/mollie-webhook` }),
          });
          const { data: oldPlan } = await admin.from("membership_plans").select("name, price_cents, period").eq("name", before.plan ?? "").maybeSingle();
          if (oldPlan) {
            undoMollie = async () => {
              await mollie(`/customers/${sub.customerId}/subscriptions/${sub.subscriptionId}`, {
                method: "PATCH",
                body: JSON.stringify({ amount: { currency: "EUR", value: (oldPlan.price_cents / 100).toFixed(2) }, interval: subscriptionInterval(oldPlan.period), description: `Art de Vie — Formule ${oldPlan.name}` }),
              }).catch((e: unknown) => console.error("[updateMember] retour arrière Mollie impossible", e));
            };
          }
        } catch (err) {
          console.error("[updateMember] abonnement Mollie non ajusté", err);
          return { ok: false as const, reason: "Le prélèvement automatique n’a pas pu suivre le changement de formule ; rien n’a été modifié." };
        }
      }
    }
    const { error } = await admin.from("profiles").update({
      full_name: data.fullName,
      phone: data.phone || null,
      plan: data.plan,
      role_label: data.roleLabel || `Membre ${data.plan}`,
      // Hors Signature, aucun concierge sur la fiche : il est choisi à chaque demande.
      concierge_referent: data.plan === "Signature" ? data.conciergeReferent || null : null,
      concierge_whatsapp: data.plan === "Signature" ? data.conciergeWhatsapp || null : null,
    }).eq("id", data.id);
    if (error) {
      if (undoMollie) await undoMollie();
      return { ok: false as const, reason: "La modification a échoué ; le prélèvement garde l’ancien tarif." };
    }
    return { ok: true as const };
  });

/** Lot 6.5 : langue de l'espace membre, modifiable par toute l'équipe. */
export const setMemberLanguage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), language: z.enum(["fr", "en"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const ids = await teamIds(admin);
    if (ids.includes(data.id)) return { ok: false as const, reason: "Ce compte appartient à l’équipe." };
    const { data: row, error } = await admin.from("profiles").update({ language: data.language }).eq("id", data.id).select("id").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "La langue n’a pas pu être enregistrée." };
    return { ok: true as const };
  });

/** Fuseau horaire du membre (ville proposée dans la liste), modifiable par toute l'équipe. */
export const setMemberTimezone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), timezone: z.string().max(64) }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { TIMEZONES } = await import("./timezone");
    if (!TIMEZONES.some((z) => z.id === data.timezone)) return { ok: false as const, reason: "Ce fuseau n’est pas proposé." };
    const ids = await teamIds(admin);
    if (ids.includes(data.id)) return { ok: false as const, reason: "Ce compte appartient à l’équipe." };
    const { data: row, error } = await (admin as any).from("profiles").update({ timezone: data.timezone }).eq("id", data.id).select("id").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "Le fuseau n’a pas pu être enregistré." };
    return { ok: true as const };
  });

export const setMemberDisabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), disabled: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    if (data.id === (context as Ctx).userId) {
      return { ok: false as const, reason: "Vous ne pouvez pas désactiver votre propre compte." };
    }
    // Désactivation : le prélèvement automatique est arrêté chez Mollie avant tout le reste.
    if (data.disabled) {
      const sub = await memberSubscription(admin, data.id);
      if (sub) {
        try {
          const { mollie } = await import("./mollie.server");
          await mollie(`/customers/${sub.customerId}/subscriptions/${sub.subscriptionId}`, { method: "DELETE" });
        } catch (err) {
          if (!String(err).includes("Mollie 404") && !String(err).includes("Mollie 422")) {
            console.error("[setMemberDisabled] abonnement Mollie non arrêté", err);
            return { ok: false as const, reason: "Le prélèvement automatique n’a pas pu être arrêté ; le compte n’a pas été désactivé." };
          }
        }
        await admin.from("profiles").update({ mollie_subscription_id: null }).eq("id", data.id);
      } else {
        // Abonnement en cours de création (« en_cours: ») ou non enregistré : tout abonnement actif du membre chez Mollie est arrêté.
        const { data: p } = await admin.from("profiles").select("mollie_customer_id").eq("id", data.id).maybeSingle();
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
            console.error("[setMemberDisabled] abonnements Mollie non vérifiés", err);
            return { ok: false as const, reason: "Le prélèvement automatique n’a pas pu être vérifié chez Mollie ; le compte n’a pas été désactivé." };
          }
          await admin.from("profiles").update({ mollie_subscription_id: null }).eq("id", data.id);
        }
      }
    }
    const { error } = await admin.auth.admin.updateUserById(data.id, { ban_duration: data.disabled ? "876000h" : "none" });
    if (error) return { ok: false as const, reason: "L’opération a échoué." };
    const { error: profileError } = await admin.from("profiles").update({ disabled_at: data.disabled ? new Date().toISOString() : null }).eq("id", data.id);
    if (profileError) {
      // La fiche et la connexion doivent dire la même chose : on revient à l'état précédent.
      await admin.auth.admin.updateUserById(data.id, { ban_duration: data.disabled ? "none" : "876000h" });
      return { ok: false as const, reason: "L’opération a échoué ; rien n’a été modifié." };
    }
    // Sessions ouvertes fermées sur-le-champ ; les règles d'accès (account_enabled) coupent aussi un jeton encore valide.
    if (data.disabled) await revokeSessions(admin, data.id);
    return { ok: true as const };
  });

export const sendMemberInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ email: z.string().trim().email().max(160) }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const origin = originOf();
    const { error } = await admin.auth.resetPasswordForEmail(data.email.toLowerCase(), origin ? { redirectTo: `${origin}/reset-password` } : {});
    if (error) return { ok: false as const, reason: "L’email n’a pas pu être envoyé." };
    return { ok: true as const };
  });

export type AdminPayment = {
  id: string;
  date: string;
  description: string;
  amountCents: number;
  currency: string;
  status: string;
  method: string | null;
  recurring: boolean;
};

export const listMemberPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: profile } = await admin
      .from("profiles")
      .select("mollie_customer_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!mollieKey()) return { configured: false as const, payments: [] as AdminPayment[] };
    if (!profile?.mollie_customer_id) return { configured: true as const, payments: [] as AdminPayment[] };
    const res = await mollie<{ _embedded?: { payments?: MolliePayment[] } }>(
      `/customers/${profile.mollie_customer_id}/payments?limit=50`,
    );
    const payments: AdminPayment[] = (res._embedded?.payments ?? []).map((p) => ({
      id: p.id,
      date: (p.createdAt ?? "").slice(0, 10),
      description: p.description ?? "Paiement",
      amountCents: Math.round(parseFloat(p.amount.value) * 100),
      currency: p.amount.currency,
      status: statusLabel[p.status] ?? p.status,
      method: p.method ?? null,
      recurring: !!p.subscriptionId,
    }));
    return { configured: true as const, payments };
  });

// ---- Lot 1.1 : demandes (équipe) ----

const requestStatus = z.enum(["Nouvelle", "En cours", "Confirmée", "Terminée", "Annulée"]);
const requestCols = "id, user_id, category, status, title, description, scheduled_date, scheduled_time, guests, concierge, concierge_id, image_key, created_at, team_reply, team_reply_at, amount_cents, delegate_record, clickup_task_id, address_id";

export const listAllRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const [requests, profiles] = await Promise.all([
      fetchAll<{ id: string; user_id: string }>((from, to) => admin.from("requests").select(requestCols).order("created_at", { ascending: false }).order("id").range(from, to)),
      fetchAll<{ id: string; full_name: string; email: string | null; plan: string | null }>((from, to) => admin.from("profiles").select("id, full_name, email, plan").order("id").range(from, to)),
    ]);
    const byId = new Map(profiles.map((p) => [p.id, p]));
    const { data: pending } = await admin.from("request_changes").select("request_id").eq("status", "en attente");
    const pendingIds = new Set((pending ?? []).map((c: { request_id: string }) => c.request_id));
    return (requests ?? []).map((r: { id: string; user_id: string }) => {
      const p = byId.get(r.user_id) as { full_name: string; email: string | null; plan: string } | undefined;
      return { ...r, member_name: p?.full_name ?? "", member_email: p?.email ?? null, member_plan: p?.plan ?? null, pending_change: pendingIds.has(r.id) };
    });
  });

export const getRequestDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { data: request } = await admin.from("requests").select(requestCols).eq("id", data.id).maybeSingle();
    if (!request) return { request: null, member: null };
    const { data: member } = await admin
      .from("profiles")
      .select("id, full_name, email, phone, plan, role_label, member_number, member_since, valid_until, disabled_at, concierge_referent")
      .eq("id", request.user_id)
      .maybeSingle();
    // Lot 5.4 : demande faite par un proche du membre.
    let delegate_name: string | null = null;
    if (request.delegate_record) {
      const { data: d } = await admin.from("member_delegates").select("full_name").eq("id", request.delegate_record).maybeSingle();
      delegate_name = d?.full_name ?? null;
    }
    // Carnet (6 décembre) : adresse choisie par le membre ou par l'équipe.
    let address: { id: string; name: string; clickup_task_id: string } | null = null;
    if (request.address_id) {
      const { data: a } = await carnetClient(admin).from("addresses").select("id, name, clickup_task_id").eq("id", request.address_id).maybeSingle();
      address = (a as typeof address) ?? null;
    }
    return { request: { ...request, delegate_name, address }, member: member ?? null };
  });

// parrain d'un membre (lot 2.2)
export const getMemberParrain = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { data: referral } = await admin
      .from("referrals")
      .select("inviter_id")
      .eq("converted_member_id", data.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!referral) return null;
    const { data: inviter } = await admin.from("profiles").select("id, full_name").eq("id", referral.inviter_id).maybeSingle();
    return inviter ? { id: inviter.id as string, full_name: inviter.full_name as string } : null;
  });

export const updateRequestStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), status: requestStatus }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { data: before, error: readError } = await admin.from("requests").select("status").eq("id", data.id).maybeSingle();
    if (readError || !before) return { ok: false as const, reason: "La demande est introuvable." };
    if (before.status === data.status) return { ok: true as const };
    const { canTransition } = await import("./team-request-rules");
    if (!canTransition(before.status, data.status)) return { ok: false as const, reason: `Une demande « ${before.status} » ne peut pas passer en « ${data.status} ».` };
    if (data.status === "Annulée") {
      const { data: invoice } = await admin.from("invoices").select("id").eq("request_id", data.id).maybeSingle();
      if (invoice) return { ok: false as const, reason: "Cette demande est facturée : régularisez d’abord la facture avant de l’annuler." };
    }
    const { data: row, error } = await admin.from("requests").update({ status: data.status }).eq("id", data.id).eq("status", before.status).select("id").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "Le statut n’a pas pu être modifié. Rechargez la demande." };
    const { error: eventError } = await admin.from("request_events").insert({ request_id: data.id, actor_id: (context as Ctx).userId, kind: "statut changé", detail: `${before.status} → ${data.status}` });
    await notifyMember(admin, data.id, "statut", (title, tr) => statusNotice(title, data.status, tr));
    if (eventError) return { ok: false as const, reason: "Le statut a changé, mais son historique n’a pas pu être enregistré. Rechargez la demande." };
    return { ok: true as const };
  });

export const setRequestConcierge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), conciergeId: z.string().uuid().nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const resolved = await resolveConcierge(admin, data.conciergeId);
    if (!resolved) return { ok: false as const, reason: "Ce compte ne fait pas partie de l’équipe." };
    const { data: row, error } = await admin.from("requests").update(resolved).eq("id", data.id).select("id").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "L’attribution a échoué." };
    const { error: eventError } = await admin.from("request_events").insert({ request_id: data.id, actor_id: (context as Ctx).userId, kind: "attribuée", detail: resolved.concierge_id ? resolved.concierge : null });
    if (eventError) return { ok: false as const, reason: "L’attribution a changé, mais son historique n’a pas pu être enregistré. Rechargez la demande." };
    return { ok: true as const };
  });

export const setRequestReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), reply: z.string().max(4000) }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { replyUpdate } = await import("./request-rules");
    const { data: row, error } = await admin.from("requests").update(replyUpdate(data.reply)).eq("id", data.id).select("id").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "La réponse n’a pas pu être enregistrée." };
    const { error: eventError } = await admin.from("request_events").insert({ request_id: data.id, actor_id: (context as Ctx).userId, kind: data.reply.trim() ? "réponse publiée" : "réponse retirée", detail: null });
    if (data.reply.trim()) await notifyMember(admin, data.id, "réponse", (title, tr) => tr("Nous avons répondu à votre demande « {title} ».", { title }));
    if (eventError) return { ok: false as const, reason: "La réponse a été enregistrée, mais son historique n’a pas pu être enregistré. Rechargez la demande." };
    return { ok: true as const };
  });


const UNASSIGNED = "À attribuer";
async function resolveConcierge(admin: any, id: string | null): Promise<{ concierge: string; concierge_id: string | null } | null> {
  if (!id) return { concierge: UNASSIGNED, concierge_id: null };
  if (!(await teamIds(admin)).includes(id)) return null;
  const { data } = await admin.from("profiles").select("full_name").eq("id", id).maybeSingle();
  return { concierge: (data?.full_name as string | undefined)?.trim() || "Équipe", concierge_id: id };
}

export const listTeamNames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { data: roles } = await admin.from("user_roles").select("user_id, role").in("role", ["admin", "concierge"]);
    const rows = (roles ?? []) as Array<{ user_id: string; role: TeamRole }>;
    if (!rows.length) return [] as Array<{ id: string; name: string; role: TeamRole }>;
    const { data } = await admin.from("profiles").select("id, full_name").in("id", rows.map((r) => r.user_id));
    const names = new Map((data ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name.trim()]));
    const byId = new Map<string, TeamRole>();
    for (const r of rows) if (byId.get(r.user_id) !== "admin") byId.set(r.user_id, r.role);
    return [...byId].map(([id, r]) => ({ id, name: (names.get(id) as string) || "Équipe", role: r })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  });

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { todayParis } = await import("./billing-webhook-rules");
    const today = todayParis();
    const ids = await teamIds(admin);
    const cols = "id, user_id, title, category, status, concierge, scheduled_date, scheduled_time, created_at";
    // Seules les demandes ouvertes sont chargées, plus la dernière reçue : le tableau de bord ne dépend pas du volume total.
    const [rows, { data: lastRows }, profiles] = await Promise.all([
      fetchAll<{ id: string; user_id: string; title: string; category: string; status: string; concierge: string; scheduled_date: string | null; scheduled_time: string | null; created_at: string }>((from, to) =>
        admin.from("requests").select(cols).in("status", ["Nouvelle", "En cours", "Confirmée"]).order("created_at", { ascending: true }).order("id").range(from, to)),
      admin.from("requests").select(cols).order("created_at", { ascending: false }).limit(1),
      fetchAll<{ id: string; full_name: string; disabled_at: string | null; valid_until: string | null; plan: string | null; concierge_whatsapp: string | null; concierge_referent: string | null }>((from, to) => admin.from("profiles").select("id, full_name, disabled_at, valid_until, plan, concierge_whatsapp, concierge_referent").order("id").range(from, to)),
    ]);
    const names = new Map(profiles.map((p) => [p.id, p.full_name]));
    const withName = (r: (typeof rows)[number]) => ({ ...r, member_name: names.get(r.user_id) ?? "" });
    const open = rows;
    const last = (lastRows ?? [])[0] as (typeof rows)[number] | undefined;
    const watch = await dashboardWatch(admin, role, rows.map(withName), ids, names, profiles);
    const { mollieMode } = await import("./mollie.server");
    return {
      watch,
      // Mode du compte Mollie (administrateurs) : à vérifier avant l'ouverture aux membres.
      mollieMode: role === "admin" ? mollieMode() : undefined,
      openCount: open.length,
      unassignedCount: open.filter((r) => r.concierge === "À attribuer").length,
      activeMembers: profiles.filter((p) => !p.disabled_at && !ids.includes(p.id)).length,
      lastRequest: last ? { id: last.id, title: last.title, created_at: last.created_at, status: last.status, member_name: names.get(last.user_id) ?? "", scheduled_date: last.scheduled_date } : null,
      byStatus: { nouvelle: open.filter((r) => r.status === "Nouvelle").length, enCours: open.filter((r) => r.status === "En cours").length, confirmee: open.filter((r) => r.status === "Confirmée").length },
      toProcess: rows.filter((r) => r.status === "Nouvelle").map(withName),
      upcoming: rows
        .filter((r) => (r.status === "En cours" || r.status === "Confirmée") && r.scheduled_date && r.scheduled_date >= today)
        .sort((a, b) => `${a.scheduled_date}${a.scheduled_time ?? ""}`.localeCompare(`${b.scheduled_date}${b.scheduled_time ?? ""}`))
        .slice(0, 5)
        .map(withName),
    };
  });

// ---- Lot 2.1 : demande au nom d'un membre, notes internes ----


export const createRequestForMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    memberId: z.string().uuid(),
    category: z.enum(REQUEST_CATEGORIES),
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().max(4000).optional().or(z.literal("")),
    scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
    scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
    guests: z.number().int().min(1).max(999).nullable().optional(),
    conciergeId: z.string().uuid().nullable(),
    addressId: z.string().uuid().nullable().optional(),
    recurrence: z.object({ rhythm: z.enum(["hebdomadaire", "mensuelle", "dates"]), dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }).nullable().optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const ids = await teamIds(admin);
    if (ids.includes(data.memberId)) return { ok: false as const, reason: "Ce compte appartient à l’équipe." };
    const { data: member } = await admin.from("profiles").select("id, disabled_at").eq("id", data.memberId).maybeSingle();
    if (!member) return { ok: false as const, reason: "Membre introuvable." };
    if (member.disabled_at) return { ok: false as const, reason: "Le compte de ce membre est désactivé." };
    const resolved = await resolveConcierge(admin, data.conciergeId);
    if (!resolved) return { ok: false as const, reason: "Ce compte ne fait pas partie de l’équipe." };
    if (data.recurrence && !data.scheduledDate) return { ok: false as const, reason: "Indiquez la date de la première échéance pour une demande récurrente." };
    if (data.addressId) {
      const { data: a } = await carnetClient(admin).from("addresses").select("id").eq("id", data.addressId).maybeSingle();
      if (!a) return { ok: false as const, reason: "Cette adresse n’est plus dans le carnet." };
    }
    const { data: row, error } = await admin.from("requests").insert({
      user_id: data.memberId,
      category: data.category,
      status: "Nouvelle",
      title: data.title,
      description: data.description || "",
      scheduled_date: data.scheduledDate || null,
      scheduled_time: data.scheduledTime || null,
      guests: data.guests ?? null,
      ...resolved,
      image_key: REQUEST_IMAGE[data.category] ?? "entree-de-nuit",
      ...(data.addressId ? { address_id: data.addressId } : {}),
    }).select("id").single();
    if (error || !row) return { ok: false as const, reason: "La demande n’a pas pu être créée." };
    const { error: eventError } = await admin.from("request_events").insert({ request_id: row.id, actor_id: context.userId, kind: "créée par l'équipe", detail: null });
    if (eventError) return { ok: false as const, reason: "La demande a été créée, mais son historique n’a pas pu être enregistré. Ne la recréez pas." };
    if (data.recurrence) {
      const { createRecurringRule } = await import("./recurring.server");
      const rec = await createRecurringRule(admin, { id: row.id, user_id: data.memberId, category: data.category, title: data.title, description: data.description || "", guests: data.guests ?? null, scheduled_date: data.scheduledDate || null, scheduled_time: data.scheduledTime || null, image_key: REQUEST_IMAGE[data.category] ?? "entree-de-nuit" }, data.recurrence, context.userId);
      if (!rec.ok) return { ok: false as const, reason: `La demande a été créée, mais pas sa récurrence : ${rec.reason}` };
    }
    return { ok: true as const, id: row.id as string };
  });

export const listRequestEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const [{ data: request, error: requestError }, { data: events, error }] = await Promise.all([
      admin.from("requests").select("user_id").eq("id", data.requestId).maybeSingle(),
      admin.from("request_events").select("id, actor_id, kind, detail, created_at").eq("request_id", data.requestId).order("created_at").order("id"),
    ]);
    if (error || requestError) throw new Error("L’historique n’a pas pu être chargé.");
    if (!request) return [];
    const ids = [...new Set((events ?? []).flatMap((e) => e.actor_id && e.actor_id !== request.user_id ? [e.actor_id] : []))];
    const { data: authors, error: authorsError } = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [], error: null };
    if (authorsError) throw new Error("Les auteurs de l’historique n’ont pas pu être chargés.");
    const names = new Map((authors ?? []).map((p) => [p.id, p.full_name.trim()]));
    const { delegateNames } = await import("./delegates.server");
    const { byAuthor } = await delegateNames(admin, { authorIds: ids.filter((id) => !names.has(id)) });
    return (events ?? []).map((e) => ({ ...e, author_name: e.actor_id === request.user_id ? "Le membre" : (e.actor_id && byAuthor.has(e.actor_id) ? `${byAuthor.get(e.actor_id)} (proche)` : null) || (e.actor_id ? names.get(e.actor_id) : null) || "Équipe" }));
  });

const replyTemplateFields = { label: z.string().trim().min(1).max(100), body: z.string().max(4000), sortOrder: z.number().int().min(0).max(100000) };

export const listReplyTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data, error } = await admin.from("reply_templates").select("id, label, body, sort_order, created_at").order("sort_order").order("created_at").order("id");
    if (error) throw new Error("Les réponses types n’ont pas pu être chargées.");
    return data ?? [];
  });

export const createReplyTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object(replyTemplateFields).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { error } = await admin.from("reply_templates").insert({ label: data.label, body: data.body, sort_order: data.sortOrder });
    return error ? { ok: false as const, reason: error.code === "23505" ? "Ce libellé existe déjà." : "La réponse type n’a pas pu être créée." } : { ok: true as const };
  });

export const updateReplyTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), ...replyTemplateFields }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: row, error } = await admin.from("reply_templates").update({ label: data.label, body: data.body, sort_order: data.sortOrder }).eq("id", data.id).select("id").maybeSingle();
    return error || !row ? { ok: false as const, reason: error?.code === "23505" ? "Ce libellé existe déjà." : "La réponse type n’a pas pu être modifiée." } : { ok: true as const };
  });

export const deleteReplyTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: row, error } = await admin.from("reply_templates").delete().eq("id", data.id).select("id").maybeSingle();
    return error || !row ? { ok: false as const, reason: "La réponse type n’a pas pu être supprimée." } : { ok: true as const };
  });

export const reorderReplyTemplates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ ids: z.array(z.string().uuid()).min(1).max(1000).refine((ids) => new Set(ids).size === ids.length) }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: rows, error } = await admin.from("reply_templates").select("id, label, body, created_at");
    if (error || !rows || rows.length !== data.ids.length || rows.some((r) => !data.ids.includes(r.id))) return { ok: false as const, reason: "La liste a changé. Rechargez les réponses types." };
    const { error: saveError } = await admin.from("reply_templates").upsert(rows.map((r) => ({ ...r, sort_order: data.ids.indexOf(r.id) + 1 })), { onConflict: "id" });
    return saveError ? { ok: false as const, reason: "L’ordre n’a pas pu être enregistré." } : { ok: true as const };
  });

export const listRequestNotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { data: notes } = await admin.from("request_notes").select("id, author_id, body, created_at").eq("request_id", data.requestId).order("created_at", { ascending: true });
    const rows = (notes ?? []) as Array<{ id: string; author_id: string; body: string; created_at: string }>;
    const authorIds = [...new Set(rows.map((n) => n.author_id))];
    const { data: authors } = authorIds.length ? await admin.from("profiles").select("id, full_name").in("id", authorIds) : { data: [] };
    const names = new Map((authors ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name]));
    return rows.map((n) => ({ ...n, author_name: names.get(n.author_id) || "Équipe" }));
  });

export const addRequestNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid(), body: z.string().trim().min(1).max(4000) }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { error } = await admin.from("request_notes").insert({ request_id: data.requestId, author_id: (context as Ctx).userId, body: data.body });
    if (error) return { ok: false as const, reason: "La note n’a pas pu être ajoutée." };
    return { ok: true as const };
  });

export const listRequestableMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const ids = await teamIds(admin);
    const data = await fetchAll<{ id: string; full_name: string; email: string | null; plan: string | null }>((from, to) => admin.from("profiles").select("id, full_name, email, plan").is("disabled_at", null).order("full_name").order("id").range(from, to));
    return (data as Array<{ id: string; full_name: string; email: string | null; plan: string }>)
      .filter((p) => !ids.includes(p.id))
      .map(({ id, full_name, email, plan }) => ({ id, full_name, email, plan }));
  });

// ---- Lot 2.2 : parrainages ----

const referralStatus = z.enum(["Invitation envoyée", "Contacté", "Converti"]);

export const listReferrals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context as Ctx);
    const referrals = await fetchAll<Record<string, unknown>>((from, to) => admin
      .from("referrals")
      .select("id, inviter_id, full_name, email, message, status, converted_member_id, created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to));
    const rows = referrals as unknown as Array<{ id: string; inviter_id: string; full_name: string; email: string; message: string | null; status: string; converted_member_id: string | null; created_at: string }>;
    const inviterIds = [...new Set(rows.map((r) => r.inviter_id))];
    const { data: inviters } = inviterIds.length ? await admin.from("profiles").select("id, full_name").in("id", inviterIds) : { data: [] };
    const names = new Map((inviters ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name]));
    // Le membre qui recommande ne sait pas si la personne est déjà cliente ; l'équipe, si.
    const emails = [...new Set(rows.map((r) => r.email.toLowerCase()))];
    const { data: known } = emails.length ? await admin.from("profiles").select("email").in("email", emails) : { data: [] };
    const existing = new Set((known ?? []).map((p: { email: string | null }) => (p.email ?? "").toLowerCase()));
    return rows.map((r) => ({ ...r, inviter_name: names.get(r.inviter_id) ?? "", already_member: existing.has(r.email.toLowerCase()) }));
  });

export const setReferralStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), status: referralStatus }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    // « Converti » suppose un membre créé et relié : il passe par « Convertir en membre ».
    if (data.status === "Converti") {
      const { data: row } = await admin.from("referrals").select("converted_member_id").eq("id", data.id).maybeSingle();
      if (!row?.converted_member_id) return { ok: false as const, reason: "Pour marquer ce parrainage converti, créez le membre avec « Convertir en membre »." };
    }
    const { error } = await admin.from("referrals").update({ status: data.status }).eq("id", data.id);
    if (error) return { ok: false as const, reason: "Le statut n’a pas pu être modifié." };
    return { ok: true as const };
  });

export const convertReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ referralId: z.string().uuid(), memberId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    if ((await teamIds(admin)).includes(data.memberId)) return { ok: false as const, reason: "Ce compte appartient à l’équipe." };
    const { error } = await admin.from("referrals").update({ status: "Converti", converted_member_id: data.memberId }).eq("id", data.referralId);
    if (error) return { ok: false as const, reason: "Le parrainage n’a pas pu être mis à jour." };
    return { ok: true as const };
  });

/** Parrainage d'une personne déjà membre : relié à sa fiche existante et marqué « Converti ». */
export const linkReferralToMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ referralId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: ref } = await admin.from("referrals").select("email").eq("id", data.referralId).maybeSingle();
    if (!ref) return { ok: false as const, reason: "Parrainage introuvable." };
    const { data: member } = await admin.from("profiles").select("id").ilike("email", exactLike(ref.email)).maybeSingle();
    if (!member) return { ok: false as const, reason: "Aucune fiche membre ne porte cette adresse." };
    if ((await teamIds(admin)).includes(member.id)) return { ok: false as const, reason: "Ce compte appartient à l’équipe." };
    const { error } = await admin.from("referrals").update({ status: "Converti", converted_member_id: member.id }).eq("id", data.referralId);
    if (error) return { ok: false as const, reason: "Le parrainage n’a pas pu être mis à jour." };
    return { ok: true as const };
  });

// ---- Lot 3.1 : rôles d'équipe ----

export const getMyTeamRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => teamRoleOf(context as Ctx));

export const listTeam = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: roles } = await admin.from("user_roles").select("user_id, role, created_at").in("role", ["admin", "concierge"]).order("created_at");
    const rows = (roles ?? []) as Array<{ user_id: string; role: TeamRole; created_at: string }>;
    const ids = [...new Set(rows.map((r) => r.user_id))];
    const { data: profiles } = ids.length ? await admin.from("profiles").select("id, full_name, email").in("id", ids) : { data: [] };
    const byId = new Map((profiles ?? []).map((p: { id: string; full_name: string; email: string | null }) => [p.id, p]));
    return ids.map((id) => {
      const own = rows.filter((r) => r.user_id === id);
      const p = byId.get(id) as { full_name: string; email: string | null } | undefined;
      return { id, full_name: p?.full_name ?? "", email: p?.email ?? null, role: (own.some((r) => r.role === "admin") ? "admin" : "concierge") as TeamRole, since: own[0]!.created_at, is_self: id === (context as Ctx).userId };
    });
  });

/** role = null : retirer de l'équipe (le compte redevient un compte membre ordinaire). */
export const setTeamRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ userId: z.string().uuid(), role: z.enum(["admin", "concierge"]).nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    if (data.userId === (context as Ctx).userId) return { ok: false as const, reason: "Vous ne pouvez pas modifier votre propre rôle." };
    const { data: current } = await admin.from("user_roles").select("role").eq("user_id", data.userId).in("role", ["admin", "concierge"]);
    const roles = (current ?? []).map((r: { role: string }) => r.role);
    if (!roles.length) return { ok: false as const, reason: "Ce compte ne fait pas partie de l’équipe." };
    if (roles.includes("admin") && data.role !== "admin") {
      const { count } = await admin.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "admin");
      if ((count ?? 0) <= 1) return { ok: false as const, reason: "Il doit toujours rester au moins un administrateur." };
    }
    if (data.role && !roles.includes(data.role)) {
      const { error } = await admin.from("user_roles").insert({ user_id: data.userId, role: data.role });
      if (error) return { ok: false as const, reason: "Le rôle n’a pas pu être modifié." };
    }
    const remove = (["admin", "concierge"] as const).filter((r) => r !== data.role && roles.includes(r));
    if (remove.length) {
      const { error } = await admin.from("user_roles").delete().eq("user_id", data.userId).in("role", remove);
      if (error) return { ok: false as const, reason: /administrateur/.test(error.message) ? "Il doit toujours rester au moins un administrateur." : "Le rôle n’a pas pu être modifié." };
    }
    if (data.role === null) {
      // Un ancien membre de l'équipe ne devient pas membre : son compte est désactivé (réactivable depuis sa fiche).
      const { error: banError } = await admin.auth.admin.updateUserById(data.userId, { ban_duration: "876000h" });
      const { error: profileError } = await admin.from("profiles").update({ disabled_at: new Date().toISOString() }).eq("id", data.userId);
      if (banError || profileError) return { ok: false as const, reason: "Le rôle est retiré, mais le compte n’a pas pu être désactivé. Désactivez-le depuis sa fiche." };
      await revokeSessions(admin, data.userId);
      // Ses demandes encore ouvertes repartent « À attribuer », pour qu'aucune ne reste suivie par un compte fermé.
      const { data: released, error: releaseError } = await admin.from("requests")
        .update({ concierge: "À attribuer", concierge_id: null })
        .eq("concierge_id", data.userId)
        .in("status", ["Nouvelle", "En cours", "Confirmée"])
        .select("id");
      if (releaseError) return { ok: false as const, reason: "Le compte est fermé, mais ses demandes n’ont pas pu être remises à attribuer. Réattribuez-les depuis la page Demandes." };
      const rows = (released ?? []) as Array<{ id: string }>;
      if (rows.length) {
        const { error: eventsError } = await admin.from("request_events").insert(rows.map((r) => ({ request_id: r.id, actor_id: (context as Ctx).userId, kind: "attribuée", detail: "À attribuer (collègue retiré de l’équipe)" })));
        if (eventsError) console.error("[historique] lignes non écrites", eventsError.message);
      }
      return { ok: true as const, released: rows.length };
    }
    return { ok: true as const };
  });

export const inviteColleague = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ fullName: z.string().trim().min(2).max(80), email: z.string().trim().email().max(160), role: z.enum(["admin", "concierge"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const email = data.email.toLowerCase();
    // L'équipe se connecte uniquement avec son compte Google Workspace professionnel.
    const { isTeamEmail, TEAM_EMAIL_DOMAIN } = await import("./team-auth-rules");
    if (!isTeamEmail(email)) return { ok: false as const, reason: `Invitez une adresse professionnelle @${TEAM_EMAIL_DOMAIN}.` };
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      password: crypto.randomUUID() + crypto.randomUUID(),
      user_metadata: { full_name: data.fullName },
      app_metadata: { account_kind: "equipe" },
    });
    if (error || !created.user) {
      const already = /already|exist|registered/i.test(error?.message ?? "");
      if (!already) return { ok: false as const, reason: "La création du compte a échoué." };
      return rejoinTeam(admin, email, data.fullName, data.role);
    }
    const id = created.user.id;
    const { error: profileError } = await admin.from("profiles").update({ full_name: data.fullName, role_label: "Équipe Art de Vie", plan: null, concierge_referent: null, concierge_whatsapp: null } as never).eq("id", id);
    const { error: roleError } = profileError ? { error: profileError } : await admin.from("user_roles").insert({ user_id: id, role: data.role });
    if (roleError) {
      await admin.auth.admin.deleteUser(id);
      return { ok: false as const, reason: "Le compte n’a pas pu être préparé ; rien n’a été créé." };
    }
    // Pas d'e-mail de mot de passe : le collègue se connecte avec Google (adresse @artdevie.co).
    return { ok: true as const, id, mailed: false };
  });

/** Compte déjà existant pour une adresse @artdevie.co : ancien collègue, ou connexion Google faite avant l'invitation. */
async function findUserIdByEmail(admin: any, email: string): Promise<string | null> {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const users = (data?.users ?? []) as Array<{ id: string; email?: string }>;
    const hit = users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (hit) return hit.id;
    if (users.length < 1000) return null;
  }
  return null;
}

async function rejoinTeam(admin: any, email: string, fullName: string, role: TeamRole) {
  const id = await findUserIdByEmail(admin, email);
  if (!id) return { ok: false as const, reason: "Cette adresse correspond déjà à un compte, introuvable pour le moment. Réessayez." };
  const { data: prof } = await admin.from("profiles").select("id, role_label").eq("id", id).maybeSingle();
  // Un membre ne devient pas collègue par ce biais.
  if (prof && prof.role_label !== "Équipe Art de Vie") return { ok: false as const, reason: "Cette adresse est celle d’un membre : elle ne peut pas rejoindre l’équipe." };
  const { error: authError } = await admin.auth.admin.updateUserById(id, { ban_duration: "none", app_metadata: { account_kind: "equipe" }, user_metadata: { full_name: fullName } });
  if (authError) return { ok: false as const, reason: "Le compte n’a pas pu être réactivé." };
  // Profil créé par le déclencheur s'il manquait (connexion Google antérieure à l'invitation), puis remis en état.
  const { error: profileError } = await admin.from("profiles").update({ full_name: fullName, role_label: "Équipe Art de Vie", plan: null, concierge_referent: null, concierge_whatsapp: null, disabled_at: null }).eq("id", id);
  if (profileError) return { ok: false as const, reason: "Le compte n’a pas pu être préparé." };
  const { error: roleError } = await admin.from("user_roles").upsert({ user_id: id, role }, { onConflict: "user_id,role", ignoreDuplicates: true });
  if (roleError) return { ok: false as const, reason: "Le rôle n’a pas pu être attribué." };
  return { ok: true as const, id, mailed: false, rejoined: true };
}

// ---------- Offres (administrateurs) ----------
/** 6 décembre : les offres utilisent les mêmes catégories que les adresses et les demandes. */
export const OFFER_CATEGORIES = REQUEST_CATEGORIES;
const offerBase = z.object({
  title: z.string().trim().min(1).max(120),
  partner: z.string().trim().min(1).max(120),
  category: z.enum(OFFER_CATEGORIES),
  place: z.string().trim().min(1).max(120),
  promo: z.string().trim().min(1).max(80),
  validity: z.string().trim().min(1).max(80),
  image_url: z.string().trim().max(300).nullable(),
  /** 6 décembre (migration 0044) : fiche du carnet concernée (une adresse ou une expérience, pas les deux) et date de fin. */
  address_id: z.string().uuid().nullable().default(null),
  experience_id: z.string().uuid().nullable().default(null),
  ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
});
const oneLink = (o: { address_id: string | null; experience_id: string | null }) => !(o.address_id && o.experience_id);
const ONE_LINK = { message: "Une offre se rattache à une adresse ou à une expérience, pas aux deux." };
const offerSchema = offerBase.refine(oneLink, ONE_LINK);
export type OfferInput = z.input<typeof offerSchema>;
export type AdminOffer = z.infer<typeof offerSchema> & { id: string; image_key: string; published: boolean; sort_order: number; preview_url: string | null };
const OFFER_LINK_KEYS = ["address_id", "experience_id", "ends_on"] as const;
/** Sans la migration 0044, les colonnes de rattachement n'existent pas : on enregistre le reste. */
function withoutOfferLinks<T extends Record<string, unknown>>(row: T): Omit<T, (typeof OFFER_LINK_KEYS)[number]> {
  const copy: Record<string, unknown> = { ...row };
  for (const k of OFFER_LINK_KEYS) delete copy[k];
  return copy as Omit<T, (typeof OFFER_LINK_KEYS)[number]>;
}

export const listOffersAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOffer[]> => {
    const admin = await assertAdmin(context as Ctx);
    const cols = "id, title, partner, category, place, promo, validity, image_key, image_url, published, sort_order";
    const read = (extra: string) => carnetClient(admin).from("offers").select(cols + extra).order("sort_order", { ascending: true });
    let { data, error } = await read(", address_id, experience_id, ends_on");
    if (error) ({ data, error } = await read(""));
    if (error) throw new Error("Lecture des offres impossible.");
    const rows = ((data ?? []) as Array<Record<string, any>>).map((o) => ({ address_id: null, experience_id: null, ends_on: null, ...o })) as Array<AdminOffer & { image_url: string | null }>;
    const paths = rows.map((o) => o.image_url).filter((p): p is string => !!p);
    const signed: Record<string, string> = {};
    if (paths.length) {
      const { data: s } = await admin.storage.from("offer-images").createSignedUrls(paths, 3600);
      for (const x of s ?? []) if (x.path && x.signedUrl) signed[x.path] = x.signedUrl;
    }
    return rows.map((o) => ({ ...o, category: o.category as OfferInput["category"], preview_url: o.image_url ? signed[o.image_url] ?? null : null }));
  });

export const createOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: OfferInput) => offerSchema.parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: last } = await admin.from("offers").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const insert = { ...data, sort_order: (last?.sort_order ?? 0) + 1, published: true };
    let { data: row, error } = await carnetClient(admin).from("offers").insert(insert).select("id").single();
    if (error && !data.address_id && !data.experience_id && !data.ends_on) ({ data: row, error } = await admin.from("offers").insert(withoutOfferLinks(insert)).select("id").single());
    if (error || !row) return { ok: false as const, reason: data.address_id || data.experience_id || data.ends_on ? "La création a échoué : le rattachement et la date de fin demandent la migration 0044." : "La création de l’offre a échoué." };
    return { ok: true as const, id: row.id as string };
  });

export const updateOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: OfferInput & { id: string }) => offerBase.extend({ id: z.string().uuid() }).refine(oneLink, ONE_LINK).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { id, ...fields } = data;
    let { error } = await carnetClient(admin).from("offers").update(fields).eq("id", id);
    if (error && !fields.address_id && !fields.experience_id && !fields.ends_on) ({ error } = await admin.from("offers").update(withoutOfferLinks(fields)).eq("id", id));
    if (error) return { ok: false as const, reason: fields.address_id || fields.experience_id || fields.ends_on ? "La modification a échoué : le rattachement et la date de fin demandent la migration 0044." : "La modification de l’offre a échoué." };
    return { ok: true as const };
  });

export const setOfferPublished = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; published: boolean }) => z.object({ id: z.string().uuid(), published: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { error } = await admin.from("offers").update({ published: data.published }).eq("id", data.id);
    if (error) return { ok: false as const, reason: "L’opération a échoué." };
    return { ok: true as const };
  });

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const uploadOfferImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: FormData) => {
    if (!(input instanceof FormData)) throw new Error("Format invalide.");
    const file = input.get("file");
    if (!(file instanceof File)) throw new Error("Aucun fichier.");
    return { file };
  })
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const ext = IMAGE_TYPES[data.file.type];
    if (!ext) return { ok: false as const, reason: "Formats acceptés : JPEG, PNG ou WebP." };
    if (data.file.size > 5 * 1024 * 1024) return { ok: false as const, reason: "La photo dépasse 5 Mo." };
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await admin.storage.from("offer-images").upload(path, await data.file.arrayBuffer(), { contentType: data.file.type, upsert: false });
    if (error) return { ok: false as const, reason: "L’envoi de la photo a échoué." };
    const { data: s } = await admin.storage.from("offer-images").createSignedUrl(path, 3600);
    return { ok: true as const, path, previewUrl: s?.signedUrl ?? null };
  });

// ---- Liaison ClickUp (30 octobre) ----
/** Relie un membre à une fiche existante de Conciergerie > Fiches clients (lien ou identifiant), ou laisse l'app en créer une. */
export const setMemberClickupTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), task: z.string().max(300) }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = (await assertAdmin(context as Ctx)) as any;
    const { parseClickupTaskId } = await import("./clickup-rules");
    const taskId = data.task.trim() ? parseClickupTaskId(data.task) : null;
    if (data.task.trim() && !taskId) return { ok: false as const, reason: "Collez le lien de la fiche ClickUp (…/t/…) ou son identifiant." };
    if (taskId) {
      const { data: taken } = await admin.from("profiles").select("id").eq("clickup_task_id", taskId).neq("id", data.id).limit(1);
      if ((taken ?? []).length) return { ok: false as const, reason: "Cette fiche est déjà reliée à un autre membre." };
    }
    const { data: p } = await admin.from("profiles").select("full_name").eq("id", data.id).maybeSingle();
    if (!p) return { ok: false as const, reason: "Membre introuvable." };
    // Fiche existante : son nom n'est pas réécrit ; le reste suit l'application.
    const { error } = await admin.from("profiles").update({ clickup_task_id: taskId, clickup_state: taskId ? { name: p.full_name.trim() } : null }).eq("id", data.id);
    if (error) return { ok: false as const, reason: "La fiche n’a pas pu être reliée." };
    await admin.rpc("clickup_enqueue", { _kind: "membre", _ref: data.id });
    const { data: reqs } = await admin.from("requests").select("id").eq("user_id", data.id).not("clickup_task_id", "is", null);
    for (const r of (reqs ?? []) as Array<{ id: string }>) await admin.rpc("clickup_enqueue", { _kind: "demande", _ref: r.id });
    return { ok: true as const };
  });

// ---- Photos de profil (30 octobre) ----
/** Liens temporaires vers les photos des comptes affichés (membres, équipe). */
export const getAvatarUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ ids: z.array(z.string().uuid()).max(500) }).parse(input))
  .handler(async ({ data, context }): Promise<Record<string, string>> => {
    const { admin } = await assertTeam(context as Ctx);
    const { avatarUrls } = await import("./avatar.server");
    return avatarUrls(admin, data.ids);
  });

/** Photo d'un membre déposée par un administrateur (par exemple à l'accueil d'un nouveau membre). */
export const setMemberAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: FormData) => {
    if (!(input instanceof FormData)) throw new Error("Format invalide.");
    const file = input.get("file");
    const memberId = z.string().uuid().parse(input.get("memberId"));
    if (!(file instanceof File)) throw new Error("Aucun fichier.");
    return { file, memberId };
  })
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { storeAvatar } = await import("./avatar.server");
    return storeAvatar(admin, data.memberId, data.file);
  });

export const removeMemberAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { clearAvatar } = await import("./avatar.server");
    return clearAvatar(admin, data.id);
  });

// ---- Lot 4.2 : montant, commission, facture d'une demande ----

type BillingInvoice = { id: string; number: string; status: string; issued_on: string; amount_cents: number };

/** Montant, formule du membre, commission et facture liée. La facture n'est détaillée que pour un administrateur. */
export const getRequestBilling = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin, role } = await assertTeam(context as Ctx);
    const { invoiceBreakdown } = await import("./billing-rules");
    const { data: request, error } = await admin.from("requests").select("id, user_id, amount_cents").eq("id", data.id).maybeSingle();
    if (error) throw new Error("Le montant n’a pas pu être chargé.");
    if (!request) return null;
    const [{ data: member }, { data: invoice }] = await Promise.all([
      admin.from("profiles").select("plan").eq("id", request.user_id).maybeSingle(),
      admin.from("invoices").select("id, number, status, issued_on, amount_cents").eq("request_id", data.id).maybeSingle(),
    ]);
    // Formule inconnue : ni commission supposée, ni facture possible (la fiche doit d'abord être corrigée).
    const { data: known } = member?.plan ? await admin.from("membership_plans").select("name").eq("name", member.plan).maybeSingle() : { data: null };
    const plan: string | null = known ? (known.name as string) : null;
    return {
      amount_cents: request.amount_cents as number | null,
      plan,
      breakdown: request.amount_cents === null || !plan ? null : invoiceBreakdown(request.amount_cents, plan),
      invoiced: !!invoice,
      invoice: role === "admin" ? ((invoice as BillingInvoice | null) ?? null) : null,
    };
  });

export const setRequestAmount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), amountCents: z.number().int().min(0).max(100_000_000).nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: invoice } = await admin.from("invoices").select("id").eq("request_id", data.id).maybeSingle();
    if (invoice) return { ok: false as const, reason: "Une facture existe déjà pour cette demande : le montant ne peut plus être modifié." };
    const { data: row, error } = await admin.from("requests").update({ amount_cents: data.amountCents }).eq("id", data.id).select("id").maybeSingle();
    // Le verrou en base (montant_facture_verrouille) couvre une facture créée au même instant.
    if (error && /montant_facture_verrouille/.test(error.message)) return { ok: false as const, reason: "Une facture existe déjà pour cette demande : le montant ne peut plus être modifié." };
    if (error || !row) return { ok: false as const, reason: "Le montant n’a pas pu être enregistré." };
    const { formatAmount } = await import("@/data/art-de-vie");
    await logEvent(admin, { request_id: data.id, actor_id: (context as Ctx).userId, kind: data.amountCents === null ? "montant retiré" : "montant renseigné", detail: data.amountCents === null ? null : formatAmount(data.amountCents) });
    return { ok: true as const };
  });

/** Crée la facture de la prestation : prestation + commission selon la formule, numéro attribué par la base. */
export const createRequestInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { invoiceBreakdown } = await import("./billing-rules");
    const { data: request } = await admin.from("requests").select("id, user_id, status, amount_cents").eq("id", data.id).maybeSingle();
    if (!request) return { ok: false as const, reason: "Demande introuvable." };
    const { canInvoice } = await import("./team-request-rules");
    if (!canInvoice(request.status)) return { ok: false as const, reason: "Une demande se facture une fois confirmée ou terminée." };
    if (!request.amount_cents) return { ok: false as const, reason: "Renseignez d’abord le montant de la prestation." };
    const { data: existing } = await admin.from("invoices").select("id").eq("request_id", data.id).maybeSingle();
    if (existing) return { ok: false as const, reason: "Une facture existe déjà pour cette demande." };
    const { data: member } = await admin.from("profiles").select("plan").eq("id", request.user_id).maybeSingle();
    // Sans formule connue, la commission serait fausse : la facture est refusée.
    const { data: plan } = member?.plan ? await admin.from("membership_plans").select("name").eq("name", member.plan).maybeSingle() : { data: null };
    if (!plan) return { ok: false as const, reason: "La formule du membre est inconnue : corrigez-la sur sa fiche avant de facturer." };
    const b = invoiceBreakdown(request.amount_cents, plan.name as string);
    // Numéro et facture dans la même transaction : aucun numéro perdu en cas d'échec ou de double clic.
    const { data: rows, error } = await admin.rpc("create_invoice", {
      _user_id: request.user_id,
      _kind: "Prestations",
      _status: "En attente",
      _amount_cents: b.total_cents,
      _request_id: request.id,
      _service_cents: b.service_cents,
      _commission_cents: b.commission_cents,
      _commission_rate: b.commission_rate,
    });
    const invoice = (rows as Array<{ id: string; number: string }> | null)?.[0];
    const duplicate = error?.code === "23505" && String(error.message ?? "").includes("invoices_request_id_key");
    const amountMoved = /montant_modifie_pendant_facturation/.test(String(error?.message ?? ""));
    if (error) console.error("[createRequestInvoice] facture non créée", error.message);
    if (error || !invoice) return { ok: false as const, reason: duplicate ? "Une facture existe déjà pour cette demande." : amountMoved ? "Le montant vient d’être modifié : vérifiez-le, puis relancez la facture." : "La facture n’a pas pu être créée." };
    await logEvent(admin, { request_id: request.id, actor_id: (context as Ctx).userId, kind: "facture créée", detail: invoice.number });
    return { ok: true as const, number: invoice.number as string };
  });

// ---- Lot 4.3 : « À surveiller », préférences du membre ----

async function dashboardWatch(admin: any, role: TeamRole, rows: Array<{ id: string; title: string; status: string; created_at: string; member_name: string; user_id: string }>, teamIdList: string[], names: Map<string, string>, members: Array<{ id: string; full_name: string; valid_until: string | null; disabled_at: string | null; plan?: string | null; concierge_whatsapp?: string | null; concierge_referent?: string | null }>) {
  // Seuls les membres Signature ont un concierge attribué : fiche à compléter si son nom ou son WhatsApp manque.
  const signatureWithoutWhatsapp = members
    .filter((m) => !m.disabled_at && !teamIdList.includes(m.id) && m.plan === "Signature"
      && !((m.concierge_referent ?? "").trim().length > 0 && (m.concierge_whatsapp ?? "").replace(/[^0-9]/g, "").length >= 8))
    .map((m) => ({ id: m.id, full_name: m.full_name }));
  const { isStaleRequest, isRenewalDue, waitingLabel, notificationFailureLabel, FAILED_INVOICE_STATUSES } = await import("./watch-rules");
  const staleRequests = rows.filter((r) => isStaleRequest(r)).map((r) => ({ id: r.id, title: r.title, member_name: r.member_name, waiting: waitingLabel(r.created_at) }));
  const { data: changes } = await admin.from("request_changes").select("id, request_id, kind, created_at").eq("status", "en attente").order("created_at");
  const titles = new Map<string, { title: string; member_name: string }>(rows.map((r) => [r.id, r]));
  // Modifications portant sur des demandes déjà closes : leur titre est lu à part.
  const missing = [...new Set(((changes ?? []) as Array<{ request_id: string }>).map((c) => c.request_id).filter((id) => !titles.has(id)))];
  if (missing.length) {
    const { data: extra } = await admin.from("requests").select("id, title, user_id").in("id", missing);
    for (const r of (extra ?? []) as Array<{ id: string; title: string; user_id: string }>) titles.set(r.id, { title: r.title, member_name: names.get(r.user_id) ?? "" });
  }
  const { changeKindLabel } = await import("./request-actions-rules");
  const pendingChanges = ((changes ?? []) as Array<{ id: string; request_id: string; kind: string; created_at: string }>).map((c) => ({ id: c.id, request_id: c.request_id, label: changeKindLabel(c.kind), title: titles.get(c.request_id)?.title ?? "Demande", member_name: titles.get(c.request_id)?.member_name ?? "" }));
  const renewals = members
    .filter((m) => !m.disabled_at && !teamIdList.includes(m.id) && isRenewalDue(m.valid_until))
    .sort((a, b) => (a.valid_until ?? "").localeCompare(b.valid_until ?? ""))
    .map((m) => ({ id: m.id, full_name: m.full_name, valid_until: m.valid_until as string }));
  // Alertes WhatsApp non parties : visibles de toute l'équipe, puisque la demande n'a peut-être été vue par personne.
  const { data: alertRows } = await admin.from("notification_failures").select("id, request_id, user_id, kind, reason, created_at").is("resolved_at", null).order("created_at", { ascending: false }).limit(50);
  const alertList = (alertRows ?? []) as Array<{ id: string; request_id: string | null; user_id: string | null; kind: string; reason: string; created_at: string }>;
  const unknownAlertRequests = [...new Set(alertList.map((a) => a.request_id).filter((id): id is string => !!id && !titles.has(id)))];
  if (unknownAlertRequests.length) {
    const { data: extra } = await admin.from("requests").select("id, title, user_id").in("id", unknownAlertRequests);
    for (const r of (extra ?? []) as Array<{ id: string; title: string; user_id: string }>) titles.set(r.id, { title: r.title, member_name: names.get(r.user_id) ?? "" });
  }
  const failedAlerts = alertList.map((a) => ({
    id: a.id,
    request_id: a.request_id,
    member_id: a.request_id ? null : a.user_id,
    title: a.request_id ? titles.get(a.request_id)?.title ?? "Demande" : a.user_id ? "Fiche client" : "Demande",
    member_name: a.request_id ? titles.get(a.request_id)?.member_name ?? "" : a.user_id ? names.get(a.user_id) ?? "" : "",
    kind: a.kind === "clickup" ? "ClickUp" : a.kind === "message" ? "Message" : "Nouvelle demande",
    reason: notificationFailureLabel(a.reason),
    created_at: a.created_at,
  }));
  if (role !== "admin") return { staleRequests, renewals, pendingChanges, signatureWithoutWhatsapp, failedAlerts, failedInvoices: null, receivedReferrals: null, failedCharges: null };
  const [{ data: invoices }, { data: referrals }, { data: failures }] = await Promise.all([
    admin.from("invoices").select("id, number, user_id, amount_cents, status, issued_on").in("status", [...FAILED_INVOICE_STATUSES]).order("issued_on", { ascending: false }),
    admin.from("referrals").select("id, full_name, inviter_id, created_at").eq("status", "Invitation envoyée").order("created_at", { ascending: true }),
    admin.from("payment_failures").select("id, user_id, amount_cents, status, created_at").is("resolved_at", null).order("created_at", { ascending: false }).limit(50),
  ]);
  return {
    staleRequests,
    renewals,
    pendingChanges,
    signatureWithoutWhatsapp,
    failedAlerts,
    failedCharges: ((failures ?? []) as Array<{ id: string; user_id: string | null; amount_cents: number; status: string; created_at: string }>).map((f) => ({ ...f, member_name: f.user_id ? names.get(f.user_id) ?? "" : "" })),
    failedInvoices: ((invoices ?? []) as Array<{ id: string; number: string; user_id: string; amount_cents: number; status: string }>).map((i) => ({ ...i, member_name: names.get(i.user_id) ?? "" })),
    receivedReferrals: ((referrals ?? []) as Array<{ id: string; full_name: string; inviter_id: string; created_at: string }>).map((r) => ({ id: r.id, full_name: r.full_name, inviter_name: names.get(r.inviter_id) ?? "", created_at: r.created_at })),
  };
}

const preferenceFields = {
  tables: z.string().max(2000),
  sejours: z.string().max(2000),
  transferts: z.string().max(2000),
  dates_cles: z.string().max(2000),
  calendrier: z.string().max(2000),
};
export type MemberAnswers = { tables_choix: string[]; sejours_choix: string[]; transferts_choix: string[]; dates_membre: string; member_updated_at: string | null };
export type MemberPreferences = { tables: string; sejours: string; transferts: string; dates_cles: string; calendrier: string; updated_at: string | null; updated_by_name: string | null; answers: MemberAnswers };

export const getMemberPreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<MemberPreferences> => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: row, error } = await admin.from("member_preferences").select("tables, sejours, transferts, dates_cles, calendrier, updated_at, updated_by, tables_choix, sejours_choix, transferts_choix, dates_membre, member_updated_at").eq("user_id", data.id).maybeSingle();
    if (error) throw new Error("Les préférences n’ont pas pu être chargées.");
    if (!row) return { tables: "", sejours: "", transferts: "", dates_cles: "", calendrier: "", updated_at: null, updated_by_name: null, answers: { tables_choix: [], sejours_choix: [], transferts_choix: [], dates_membre: "", member_updated_at: null } };
    let updatedByName: string | null = null;
    if (row.updated_by) {
      const { data: author } = await admin.from("profiles").select("full_name").eq("id", row.updated_by).maybeSingle();
      updatedByName = author?.full_name?.trim() || "Équipe";
    }
    return {
      tables: row.tables, sejours: row.sejours, transferts: row.transferts, dates_cles: row.dates_cles, calendrier: row.calendrier, updated_at: row.updated_at, updated_by_name: updatedByName,
      answers: { tables_choix: row.tables_choix ?? [], sejours_choix: row.sejours_choix ?? [], transferts_choix: row.transferts_choix ?? [], dates_membre: row.dates_membre ?? "", member_updated_at: row.member_updated_at ?? null },
    };
  });

export const saveMemberPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), ...preferenceFields }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const ids = await teamIds(admin);
    if (ids.includes(data.id)) return { ok: false as const, reason: "Ce compte appartient à l’équipe." };
    const { id, ...fields } = data;
    const trimmed = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()]));
    const { error } = await admin.from("member_preferences").upsert({ user_id: id, ...trimmed, updated_at: new Date().toISOString(), updated_by: (context as Ctx).userId }, { onConflict: "user_id" });
    if (error) return { ok: false as const, reason: "Les préférences n’ont pas pu être enregistrées." };
    return { ok: true as const };
  });

// ---- Lot 4.3 : notifications au membre, dans l'application ----

type Tr = (fr: string, vars?: Record<string, string | number>) => string;

function statusNotice(title: string, status: string, tr: Tr): string {
  switch (status) {
    case "En cours": return tr("Votre demande « {title} » est prise en charge.", { title });
    case "Confirmée": return tr("Votre demande « {title} » est confirmée.", { title });
    case "Terminée": return tr("Votre demande « {title} » est terminée.", { title });
    case "Annulée": return tr("Votre demande « {title} » a été annulée.", { title });
    default: return tr("Votre demande « {title} » est de nouveau en attente de prise en charge.", { title });
  }
}

/**
 * Crée une notification pour le membre, s'il a laissé « Mes demandes » activé. Ne bloque jamais l'action de l'équipe.
 * Lot 6.5 : le texte est rédigé dans la langue du membre au moment de l'envoi.
 */
async function notifyMember(admin: any, requestId: string, kind: string, body: (title: string, tr: Tr) => string) {
  try {
    const { data: request } = await admin.from("requests").select("user_id, title").eq("id", requestId).maybeSingle();
    if (!request) return;
    const { data: profile } = await admin.from("profiles").select("notify_requests, notify_messages, language").eq("id", request.user_id).maybeSingle();
    // Messages de l'équipe : réglage « Messages » ; statuts et réponses : réglage « Mes demandes ».
    if (!(kind === "message" ? profile?.notify_messages : profile?.notify_requests)) return;
    const { error } = await admin.from("member_notifications").insert({ user_id: request.user_id, request_id: requestId, kind, body: body(request.title, (fr, vars) => translate(profile?.language === "en" ? "en" : "fr", fr, vars)) });
    if (error) console.error("[notifyMember] notification non créée", error.message);
  } catch (err) {
    console.error("[notifyMember] notification non créée", err);
  }
}

// ---- Lot 5.1 : fil d'échanges avec le membre ----

export type RequestMessage = { id: string; author_role: "membre" | "équipe"; author_name: string; body: string; created_at: string };

export const listRequestMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<RequestMessage[]> => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: rows, error } = await admin.from("request_messages").select("id, author_id, author_role, body, created_at").eq("request_id", data.requestId).order("created_at").order("id");
    if (error) throw new Error("Les échanges n’ont pas pu être chargés.");
    const ids = [...new Set((rows ?? []).flatMap((m) => (m.author_id ? [m.author_id] : [])))];
    const { data: authors } = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
    const names = new Map((authors ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name.trim()]));
    const { delegateNames } = await import("./delegates.server");
    const { byAuthor } = await delegateNames(admin, { authorIds: ids.filter((id) => !names.has(id)) });
    return (rows ?? []).map((m) => ({
      id: m.id,
      author_role: m.author_role as "membre" | "équipe",
      author_name: (m.author_id ? names.get(m.author_id) ?? (byAuthor.has(m.author_id) ? `${byAuthor.get(m.author_id)} (proche)` : null) : null) || (m.author_role === "membre" ? "Le membre" : "Équipe"),
      body: m.body,
      created_at: m.created_at,
    }));
  });

export const sendTeamMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid(), body: z.string().trim().min(1).max(4000) }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { error } = await admin.from("request_messages").insert({ request_id: data.requestId, author_id: (context as Ctx).userId, author_role: "équipe", body: data.body });
    if (error) return { ok: false as const, reason: "Le message n’a pas pu être envoyé." };
    await logEvent(admin, { request_id: data.requestId, actor_id: (context as Ctx).userId, kind: "message envoyé", detail: null });
    await notifyMember(admin, data.requestId, "message", (title, tr) => tr("Nous vous avons écrit au sujet de « {title} ».", { title }));
    return { ok: true as const };
  });

// ---- Lot 5.2 : pièces jointes ----

export type TeamRequestFile = { id: string; name: string; size: number; mime: string; visible_to_member: boolean; created_at: string; uploaded_by_name: string };

export const listRequestFiles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<TeamRequestFile[]> => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: rows, error } = await admin.from("request_files").select("id, name, size, mime, visible_to_member, created_at, uploaded_by").eq("request_id", data.requestId).order("created_at");
    if (error) throw new Error("Les pièces jointes n’ont pas pu être chargées.");
    const ids = [...new Set((rows ?? []).flatMap((f) => (f.uploaded_by ? [f.uploaded_by] : [])))];
    const { data: authors } = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
    const names = new Map((authors ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name.trim()]));
    return (rows ?? []).map((f) => ({ id: f.id, name: f.name, size: f.size, mime: f.mime, visible_to_member: f.visible_to_member, created_at: f.created_at, uploaded_by_name: (f.uploaded_by ? names.get(f.uploaded_by) : null) || "Équipe" }));
  });

export const uploadRequestFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: FormData) => {
    if (!(input instanceof FormData)) throw new Error("Format invalide.");
    const file = input.get("file");
    const requestId = z.string().uuid().parse(input.get("requestId"));
    if (!(file instanceof File)) throw new Error("Aucun fichier.");
    return { file, requestId, visible: input.get("visible") === "true" };
  })
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { fileProblem, cleanFileName, FILE_TYPES } = await import("./request-actions-rules");
    const problem = fileProblem(data.file);
    if (problem) return { ok: false as const, reason: problem };
    const { data: request } = await admin.from("requests").select("id").eq("id", data.requestId).maybeSingle();
    if (!request) return { ok: false as const, reason: "Demande introuvable." };
    const path = `${data.requestId}/${crypto.randomUUID()}.${FILE_TYPES[data.file.type]!.ext}`;
    const { error: uploadError } = await admin.storage.from("request-files").upload(path, await data.file.arrayBuffer(), { contentType: data.file.type, upsert: false });
    if (uploadError) return { ok: false as const, reason: "L’envoi du fichier a échoué." };
    const name = cleanFileName(data.file.name);
    const { error } = await admin.from("request_files").insert({ request_id: data.requestId, path, name, size: data.file.size, mime: data.file.type, uploaded_by: (context as Ctx).userId, visible_to_member: data.visible });
    if (error) {
      await admin.storage.from("request-files").remove([path]);
      return { ok: false as const, reason: "Le fichier n’a pas pu être enregistré." };
    }
    await logEvent(admin, { request_id: data.requestId, actor_id: (context as Ctx).userId, kind: "pièce jointe ajoutée", detail: `${name}${data.visible ? " · visible par le membre" : " · interne"}` });
    if (data.visible) await notifyMember(admin, data.requestId, "document", (title, tr) => tr("Un document a été ajouté à votre demande « {title} ».", { title }));
    return { ok: true as const };
  });

export const setRequestFileVisibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), visible: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: file } = await admin.from("request_files").select("request_id, name, visible_to_member").eq("id", data.id).maybeSingle();
    if (!file) return { ok: false as const, reason: "Fichier introuvable." };
    if (file.visible_to_member === data.visible) return { ok: true as const };
    const { error } = await admin.from("request_files").update({ visible_to_member: data.visible }).eq("id", data.id);
    if (error) return { ok: false as const, reason: "La visibilité n’a pas pu être modifiée." };
    await logEvent(admin, { request_id: file.request_id, actor_id: (context as Ctx).userId, kind: data.visible ? "document rendu visible" : "document rendu interne", detail: file.name });
    if (data.visible) await notifyMember(admin, file.request_id, "document", (title, tr) => tr("Un document a été ajouté à votre demande « {title} ».", { title }));
    return { ok: true as const };
  });

/** Lien de téléchargement signé, valable cinq minutes. */
export const getRequestFileUrl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: file } = await admin.from("request_files").select("path, name").eq("id", data.id).maybeSingle();
    if (!file) return { ok: false as const, reason: "Fichier introuvable." };
    const { data: signed, error } = await admin.storage.from("request-files").createSignedUrl(file.path, 300, { download: file.name });
    if (error || !signed) return { ok: false as const, reason: "Le lien de téléchargement n’a pas pu être créé." };
    return { ok: true as const, url: signed.signedUrl };
  });

// ---- Lot 5.3 : demandes de modification, avis ----

export type TeamChange = { id: string; kind: string; label: string; body: string; status: string; created_at: string; decided_at: string | null; decided_by_name: string | null };

export const listRequestChanges = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<TeamChange[]> => {
    const { admin } = await assertTeam(context as Ctx);
    const { changeKindLabel } = await import("./request-actions-rules");
    const { data: rows, error } = await admin.from("request_changes").select("id, kind, body, status, created_at, decided_at, decided_by").eq("request_id", data.requestId).order("created_at", { ascending: false });
    if (error) throw new Error("Les demandes de modification n’ont pas pu être chargées.");
    const ids = [...new Set((rows ?? []).flatMap((c) => (c.decided_by ? [c.decided_by] : [])))];
    const { data: authors } = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
    const names = new Map((authors ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name.trim()]));
    return (rows ?? []).map((c) => ({ id: c.id, kind: c.kind, label: changeKindLabel(c.kind), body: c.body, status: c.status, created_at: c.created_at, decided_at: c.decided_at, decided_by_name: c.decided_by ? names.get(c.decided_by) ?? "Équipe" : null }));
  });

/** Accepter ne modifie rien automatiquement : l'équipe met ensuite la demande à jour elle-même. */
export const decideRequestChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), decision: z.enum(["acceptée", "refusée"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    if (data.decision === "acceptée") {
      // Une annulation acceptée annule la demande : impossible tant qu'une facture existe.
      const { data: pendingChange } = await admin.from("request_changes").select("request_id, kind").eq("id", data.id).maybeSingle();
      if (pendingChange?.kind === "annulation") {
        const { data: invoice } = await admin.from("invoices").select("id").eq("request_id", pendingChange.request_id).maybeSingle();
        if (invoice) return { ok: false as const, reason: "Cette demande est facturée : régularisez d’abord la facture avant d’accepter l’annulation." };
        const { data: req } = await admin.from("requests").select("status").eq("id", pendingChange.request_id).maybeSingle();
        if (req?.status === "Terminée") return { ok: false as const, reason: "La demande est terminée : l’annulation ne peut plus être acceptée. Refusez-la en l’expliquant au membre." };
      }
    }
    const { data: row, error } = await admin.from("request_changes").update({ status: data.decision, decided_by: (context as Ctx).userId, decided_at: new Date().toISOString() }).eq("id", data.id).eq("status", "en attente").select("request_id, kind").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "Cette demande de modification a déjà été traitée." };
    const { changeKindLabel } = await import("./request-actions-rules");
    await logEvent(admin, { request_id: row.request_id, actor_id: (context as Ctx).userId, kind: data.decision === "acceptée" ? "modification acceptée" : "modification refusée", detail: changeKindLabel(row.kind) });
    // Annulation acceptée : la demande passe en « Annulée » (sauf si elle est déjà close).
    if (data.decision === "acceptée" && row.kind === "annulation") {
      const { data: before } = await admin.from("requests").select("status").eq("id", row.request_id).maybeSingle();
      if (before && before.status !== "Annulée" && before.status !== "Terminée") {
        const { data: cancelled } = await admin.from("requests").update({ status: "Annulée" }).eq("id", row.request_id).eq("status", before.status).select("id").maybeSingle();
        if (cancelled) {
          await logEvent(admin, { request_id: row.request_id, actor_id: (context as Ctx).userId, kind: "statut changé", detail: `${before.status} → Annulée` });
          await notifyMember(admin, row.request_id, "statut", (title, tr) => tr("Votre demande « {title} » a été annulée.", { title }));
          return { ok: true as const };
        }
      }
    }
    await notifyMember(admin, row.request_id, "statut", (title, tr) => data.decision === "acceptée" ? tr("Votre demande de modification pour « {title} » est acceptée.", { title }) : tr("Votre demande de modification pour « {title} » n’a pas pu être retenue.", { title }));
    return { ok: true as const };
  });

export type TeamReview = { rating: string; comment: string; created_at: string };

export const getRequestReview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<TeamReview | null> => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: review } = await admin.from("request_reviews").select("rating, comment, created_at").eq("request_id", data.requestId).maybeSingle();
    return review ?? null;
  });

export const listMemberReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ memberId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: reviews } = await admin.from("request_reviews").select("request_id, rating, comment, created_at").eq("user_id", data.memberId).order("created_at", { ascending: false });
    const ids = (reviews ?? []).map((r) => r.request_id);
    const { data: requests } = ids.length ? await admin.from("requests").select("id, title").in("id", ids) : { data: [] };
    const titles = new Map((requests ?? []).map((r: { id: string; title: string }) => [r.id, r.title]));
    return (reviews ?? []).map((r) => ({ ...r, title: titles.get(r.request_id) ?? "Demande" }));
  });

// ---- Lot 6.1 : proposition à valider ----

export type TeamProposal = { id: string; status: string; created_at: string; decided_at: string | null; options: Array<{ id: string; label: string; detail: string; estimate_cents: number | null; chosen: boolean }> };

export const listRequestProposals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<TeamProposal[]> => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: proposals, error } = await admin.from("request_proposals").select("id, status, created_at, decided_at").eq("request_id", data.requestId).order("created_at", { ascending: false });
    if (error) throw new Error("Les propositions n’ont pas pu être chargées.");
    const ids = (proposals ?? []).map((p) => p.id);
    const { data: options } = ids.length ? await admin.from("request_proposal_options").select("id, proposal_id, label, detail, estimate_cents, chosen, sort_order").in("proposal_id", ids).order("sort_order") : { data: [] };
    return (proposals ?? []).map((p) => ({ ...p, options: (options ?? []).filter((o: { proposal_id: string }) => o.proposal_id === p.id).map(({ id, label, detail, estimate_cents, chosen }: { id: string; label: string; detail: string; estimate_cents: number | null; chosen: boolean }) => ({ id, label, detail, estimate_cents, chosen })) }));
  });

export const sendProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    requestId: z.string().uuid(),
    options: z.array(z.object({ label: z.string().trim().min(1).max(160), detail: z.string().trim().max(2000), estimateCents: z.number().int().min(0).max(100_000_000).nullable() })).min(1).max(6),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { isOpenStatus } = await import("./team-request-rules");
    const { data: parent } = await admin.from("requests").select("status").eq("id", data.requestId).maybeSingle();
    if (!parent) return { ok: false as const, reason: "La demande est introuvable." };
    if (!isOpenStatus(parent.status)) return { ok: false as const, reason: "Une demande close ne reçoit plus de proposition." };
    const { data: proposal, error } = await admin.from("request_proposals").insert({ request_id: data.requestId, created_by: (context as Ctx).userId }).select("id").single();
    if (error || !proposal) return { ok: false as const, reason: error?.code === "23505" ? "Une proposition attend déjà la réponse du membre." : "La proposition n’a pas pu être envoyée." };
    const { error: optionsError } = await admin.from("request_proposal_options").insert(data.options.map((o, i) => ({ proposal_id: proposal.id, label: o.label, detail: o.detail, estimate_cents: o.estimateCents, sort_order: i })));
    if (optionsError) {
      await admin.from("request_proposals").delete().eq("id", proposal.id);
      return { ok: false as const, reason: "La proposition n’a pas pu être envoyée." };
    }
    await logEvent(admin, { request_id: data.requestId, actor_id: (context as Ctx).userId, kind: "proposition envoyée", detail: `${data.options.length} option${data.options.length > 1 ? "s" : ""}` });
    await notifyMember(admin, data.requestId, "proposition", (title, tr) => data.options.length > 1 ? tr("Nous vous proposons {n} options pour « {title} ».", { n: data.options.length, title }) : tr("Nous vous proposons une option pour « {title} ».", { title }));
    return { ok: true as const };
  });

/** Retire une proposition restée sans réponse (erreur de saisie, situation changée). */
export const withdrawProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: row, error } = await admin.from("request_proposals").delete().eq("id", data.id).eq("status", "en attente").select("request_id").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "Le membre a déjà répondu à cette proposition." };
    await logEvent(admin, { request_id: row.request_id, actor_id: (context as Ctx).userId, kind: "proposition retirée", detail: null });
    return { ok: true as const };
  });

// ---- Lot 6.3 : agenda de l'équipe ----

export type AgendaItem = {
  key: string;
  kind: "demande" | "echeance";
  date: string;
  time: string | null;
  title: string;
  status: string;
  member_id: string;
  member_name: string;
  concierge_id: string | null;
  request_id: string | null;
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Prestations datées (hors annulées) et échéances récurrentes à venir, entre deux dates incluses. */
export const getAgenda = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ from: isoDate, to: isoDate }).refine((v) => v.from <= v.to).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { occurrencesBetween } = await import("./agenda-rules");
    const { todayParis } = await import("./billing-webhook-rules");
    const today = todayParis();
    // Lecture par pages de 1 000 : aucune ligne de l'agenda n'est tronquée en silence.
    let requests: any[], rules: any[], profiles: Array<{ id: string; full_name: string }>;
    try {
      [requests, rules, profiles] = await Promise.all([
        fetchAll<any>((from, to) => admin.from("requests").select("id, user_id, title, status, scheduled_date, scheduled_time, concierge_id, recurring_id, created_at").gte("scheduled_date", data.from).lte("scheduled_date", data.to).neq("status", "Annulée").order("scheduled_date").order("id").range(from, to)),
        fetchAll<any>((from, to) => admin.from("recurring_requests").select("id, user_id, title, rhythm, start_date, dates, end_date, paused, last_occurrence, scheduled_time").eq("paused", false).order("id").range(from, to)),
        fetchAll<{ id: string; full_name: string }>((from, to) => admin.from("profiles").select("id, full_name").order("id").range(from, to)),
      ]);
    } catch {
      throw new Error("L’agenda n’a pas pu être chargé.");
    }
    const names = new Map((profiles ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name]));
    const items: AgendaItem[] = (requests ?? []).map((r: any) => ({
      key: r.id, kind: "demande" as const, date: r.scheduled_date, time: r.scheduled_time ? (/^\d{2}:\d{2}(:\d{2})?$/.test(String(r.scheduled_time)) ? String(r.scheduled_time).slice(0, 5) : String(r.scheduled_time)) : null,
      title: r.title, status: r.status, member_id: r.user_id, member_name: names.get(r.user_id) ?? "", concierge_id: r.concierge_id ?? null, request_id: r.id,
    }));
    const ruleList = (rules ?? []) as Array<any>;
    if (ruleList.length > 0) {
      // Dernière demande de chaque série : donne le concierge habituel.
      const { data: lastRequests } = await admin.from("requests").select("id, recurring_id, concierge_id, scheduled_date, created_at").in("recurring_id", ruleList.map((r) => r.id)).order("created_at", { ascending: false });
      const latest = new Map<string, { id: string; concierge_id: string | null }>();
      for (const r of (lastRequests ?? []) as Array<{ id: string; recurring_id: string; concierge_id: string | null }>) if (!latest.has(r.recurring_id)) latest.set(r.recurring_id, r);
      const from = data.from > today ? data.from : today;
      for (const rule of ruleList) {
        if (from > data.to) break;
        const last = latest.get(rule.id) ?? null;
        for (const date of occurrencesBetween({ ...rule, dates: rule.dates ?? [] }, from, data.to)) {
          items.push({
            key: `${rule.id}:${date}`, kind: "echeance", date, time: rule.scheduled_time ? String(rule.scheduled_time).slice(0, 5) : null,
            title: rule.title, status: "À venir", member_id: rule.user_id, member_name: names.get(rule.user_id) ?? "", concierge_id: last?.concierge_id ?? null, request_id: null, // échéance pas encore créée : le lien ouvre la fiche du membre, pas la demande précédente
          });
        }
      }
    }
    items.sort((a, b) => `${a.date}${a.time ?? "99"}`.localeCompare(`${b.date}${b.time ?? "99"}`) || a.title.localeCompare(b.title));
    return { items, me: (context as Ctx).userId };
  });

// ---- Lot 6.4 : relevé du mois d'un membre ----

export const getMemberStatement = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(input))
  .handler(async ({ data, context }) => {
    // Montants facturés : réservés aux administrateurs.
    const admin = await assertAdmin(context as Ctx);
    const { statementLines, STATEMENT_STATUSES } = await import("./member-rules");
    const [{ data: member }, { data: rows, error }] = await Promise.all([
      admin.from("profiles").select("full_name, member_number, language, plan").eq("id", data.id).maybeSingle(),
      admin.from("requests").select("id, title, status, amount_cents, scheduled_date, created_at, invoice:invoices(amount_cents, status)").eq("user_id", data.id).in("status", [...STATEMENT_STATUSES]),
    ]);
    if (error || !member) throw new Error("Le relevé n’a pas pu être chargé.");
    return { member_name: member.full_name as string, member_number: member.member_number as string, language: (member.language === "en" ? "en" : "fr") as "fr" | "en", lines: statementLines(rows ?? [], data.month, member.plan) };
  });

// ---- Écarts avec la maquette V4 équipe (22 octobre) ----

/** « Prendre en charge » : la demande passe En cours et, si elle n'est attribuée à personne, à l'appelant. */
export const takeRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const me = (context as Ctx).userId;
    const { data: request } = await admin.from("requests").select("id, status, concierge_id").eq("id", data.id).maybeSingle();
    if (!request) return { ok: false as const, reason: "La demande est introuvable." };
    if (request.status !== "Nouvelle") return { ok: false as const, reason: "Cette demande est déjà prise en charge." };
    const resolved = request.concierge_id ? null : await resolveConcierge(admin, me);
    const { data: row, error } = await admin.from("requests").update({ status: "En cours", ...(resolved ?? {}) }).eq("id", data.id).eq("status", "Nouvelle").select("id").maybeSingle();
    if (error || !row) return { ok: false as const, reason: "La prise en charge a échoué. Rechargez la page." };
    const events = [{ request_id: data.id, actor_id: me, kind: "statut changé", detail: "Nouvelle → En cours" }];
    if (resolved?.concierge_id) events.push({ request_id: data.id, actor_id: me, kind: "attribuée", detail: resolved.concierge });
    { const { error: eventsError } = await admin.from("request_events").insert(events); if (eventsError) console.error("[historique] lignes non écrites", eventsError.message); }
    await notifyMember(admin, data.id, "statut", (title, tr) => statusNotice(title, "En cours", tr));
    return { ok: true as const };
  });

/** « Renvoyer la proposition » : nouvelle notification au membre pour la proposition en attente. */
export const resendProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: proposal } = await admin.from("request_proposals").select("id, request_id, status").eq("id", data.id).maybeSingle();
    if (!proposal || proposal.status !== "en attente") return { ok: false as const, reason: "Aucune proposition en attente." };
    // Pas de relance sur une demande close (terminée ou annulée).
    const { data: parent } = await admin.from("requests").select("status").eq("id", proposal.request_id).maybeSingle();
    const { isOpenStatus } = await import("./team-request-rules");
    if (!parent || !isOpenStatus(parent.status)) return { ok: false as const, reason: "La demande est close : la proposition ne peut plus être renvoyée." };
    const { count } = await admin.from("request_proposal_options").select("id", { count: "exact", head: true }).eq("proposal_id", proposal.id);
    const n = count ?? 1;
    await logEvent(admin, { request_id: proposal.request_id, actor_id: (context as Ctx).userId, kind: "proposition renvoyée", detail: null });
    await notifyMember(admin, proposal.request_id, "proposition", (title, tr) => n > 1 ? tr("Nous vous proposons {n} options pour « {title} ».", { n, title }) : tr("Nous vous proposons une option pour « {title} ».", { title }));
    return { ok: true as const };
  });

// ---- Lot 5.4 : proches autorisés ----

export type TeamDelegate = { id: string; full_name: string; email: string; relation: string | null; status: string; invited_at: string; decided_at: string | null; revoked_at: string | null };

export const listMemberDelegates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ memberId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<TeamDelegate[]> => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: rows, error } = await admin
      .from("member_delegates")
      .select("id, full_name, email, relation, status, invited_at, decided_at, revoked_at")
      .eq("member_id", data.memberId)
      .order("invited_at", { ascending: false });
    if (error) throw new Error("Les proches n’ont pas pu être chargés.");
    return (rows ?? []) as TeamDelegate[];
  });

/** Proches en attente de confirmation, pour le tableau de bord. */
export const listPendingDelegates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: rows } = await admin.from("member_delegates").select("id, member_id, full_name, invited_at").eq("status", "en_attente").order("invited_at");
    const ids = [...new Set((rows ?? []).map((r: { member_id: string }) => r.member_id))];
    const { data: members } = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
    const names = new Map((members ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name]));
    return (rows ?? []).map((r: { id: string; member_id: string; full_name: string; invited_at: string }) => ({ ...r, member_name: names.get(r.member_id) ?? "" }));
  });

/**
 * Confirmation d'un proche (administrateurs) : l'identité a été vérifiée par l'équipe.
 * Crée un compte de proche (sans profil membre) et lui envoie le lien pour choisir son mot de passe.
 */
export const approveDelegate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { data: row } = await admin.from("member_delegates").select("id, member_id, full_name, email, status").eq("id", data.id).maybeSingle();
    if (!row || row.status !== "en_attente") return { ok: false as const, reason: "Cette invitation n’est plus en attente." };
    const { data: member } = await admin.from("profiles").select("disabled_at").eq("id", row.member_id).maybeSingle();
    if (!member || member.disabled_at) return { ok: false as const, reason: "Le compte du membre n’est pas actif." };

    let delegateId: string | null = null;
    let createdNow = false;
    const { data: created, error } = await admin.auth.admin.createUser({
      email: row.email,
      email_confirm: true,
      password: crypto.randomUUID() + crypto.randomUUID(),
      user_metadata: { full_name: row.full_name, account_kind: "proche" },
      app_metadata: { account_kind: "proche" },
    });
    if (created?.user) {
      delegateId = created.user.id;
      createdNow = true;
    } else if (/already|exist|registered/i.test(error?.message ?? "")) {
      // Adresse déjà connue : seul un ancien compte de proche peut être réutilisé, jamais un compte membre ou d'équipe.
      const { data: previous } = await admin.from("member_delegates").select("delegate_id").ilike("email", exactLike(row.email)).not("delegate_id", "is", null).limit(1);
      const candidate = previous?.[0]?.delegate_id as string | undefined;
      if (candidate) {
        const [{ data: profile }, ids] = await Promise.all([admin.from("profiles").select("id").eq("id", candidate).maybeSingle(), teamIds(admin)]);
        if (!profile && !ids.includes(candidate)) {
          const { error: unbanError } = await admin.auth.admin.updateUserById(candidate, { ban_duration: "none" });
          if (!unbanError) delegateId = candidate;
        }
      }
      if (!delegateId) return { ok: false as const, reason: "Cette adresse correspond déjà à un compte Art de Vie : elle ne peut pas servir de proche." };
    } else {
      return { ok: false as const, reason: "Le compte du proche n’a pas pu être créé." };
    }

    const { data: updated, error: updateError } = await admin
      .from("member_delegates")
      .update({ status: "actif", delegate_id: delegateId, decided_at: new Date().toISOString(), decided_by: (context as Ctx).userId })
      .eq("id", row.id)
      .eq("status", "en_attente")
      .select("id")
      .maybeSingle();
    if (updateError || !updated) {
      if (createdNow && delegateId) await admin.auth.admin.deleteUser(delegateId);
      if (updateError?.code === "23505") return { ok: false as const, reason: "Cette personne est déjà proche autorisé d’un autre membre : retirez d’abord cet accès, ou refusez l’invitation." };
      return { ok: false as const, reason: "L’accès n’a pas pu être activé." };
    }
    const origin = originOf();
    const { error: mailError } = await admin.auth.resetPasswordForEmail(row.email, origin ? { redirectTo: `${origin}/reset-password` } : {});
    return { ok: true as const, mailed: !mailError };
  });

export const refuseDelegate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: row, error } = await admin
      .from("member_delegates")
      .update({ status: "refuse", decided_at: new Date().toISOString(), decided_by: (context as Ctx).userId })
      .eq("id", data.id)
      .eq("status", "en_attente")
      .select("id")
      .maybeSingle();
    if (error || !row) return { ok: false as const, reason: "Cette invitation n’est plus en attente." };
    return { ok: true as const };
  });

export const revokeDelegateTeam = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { data: row } = await admin.from("member_delegates").select("id, status, delegate_id").eq("id", data.id).maybeSingle();
    if (!row) return { ok: false as const, reason: "Ce proche est introuvable." };
    const { revokeDelegation } = await import("./delegates.server");
    return revokeDelegation(admin, row, (context as Ctx).userId);
  });

// ---- RGPD (30 octobre) : export et anonymisation d'un membre, réservés aux administrateurs ----

/** Lit une requête par paquets d'identifiants (filtre « in » limité) et par pages de 1 000 lignes ; toute erreur est remontée. */
async function fetchByIds<T>(ids: string[], page: (chunk: string[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    rows.push(...(await fetchAll<T>((from, to) => page(chunk, from, to))));
  }
  return rows;
}

/** Toutes les données d'un membre, en un fichier JSON remis au membre sur demande (droit d'accès et de portabilité). */
export const exportMemberData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = (await assertAdmin(context as Ctx)) as any;
    try {
      const { data: profile, error: profileError } = await admin.from("profiles").select("full_name, email, phone, plan, role_label, member_number, member_since, valid_until, language, timezone, concierge_referent, created_at").eq("id", data.id).maybeSingle();
      if (profileError) throw new Error(profileError.message);
      if (!profile) return { ok: false as const, reason: "Membre introuvable." };
      const requests = await fetchAll<Record<string, unknown>>((from, to) => admin.from("requests").select("id, category, title, description, status, scheduled_date, scheduled_time, guests, team_reply, team_reply_at, created_at").eq("user_id", data.id).order("created_at").order("id").range(from, to));
      const ids = requests.map((r) => r["id"] as string);
      const [messages, files, changes, proposals] = await Promise.all([
        fetchByIds<Record<string, unknown>>(ids, (c, f, t) => admin.from("request_messages").select("request_id, author_role, body, created_at").in("request_id", c).order("created_at").order("id").range(f, t)),
        fetchByIds<Record<string, unknown>>(ids, (c, f, t) => admin.from("request_files").select("request_id, name, mime, size, created_at").eq("visible_to_member", true).in("request_id", c).order("id").range(f, t)),
        fetchByIds<Record<string, unknown>>(ids, (c, f, t) => admin.from("request_changes").select("request_id, kind, body, status, created_at").in("request_id", c).order("id").range(f, t)),
        fetchByIds<Record<string, unknown>>(ids, (c, f, t) => admin.from("request_proposals").select("id, request_id, status, created_at, decided_at").in("request_id", c).order("id").range(f, t)),
      ]);
      const options = await fetchByIds<Record<string, unknown>>(proposals.map((p) => p["id"] as string), (c, f, t) => admin.from("request_proposal_options").select("proposal_id, label, detail, estimate_cents, chosen").in("proposal_id", c).order("id").range(f, t));
      const [reviews, invoices, delegates, referrals, recurring] = await Promise.all([
        fetchAll<Record<string, unknown>>((f, t) => admin.from("request_reviews").select("request_id, rating, comment, created_at").eq("user_id", data.id).order("request_id").range(f, t)),
        fetchAll<Record<string, unknown>>((f, t) => admin.from("invoices").select("number, kind, status, issued_on, amount_cents, service_cents, commission_cents").eq("user_id", data.id).order("issued_on").order("id").range(f, t)),
        fetchAll<Record<string, unknown>>((f, t) => admin.from("member_delegates").select("full_name, email, relation, status, invited_at").eq("member_id", data.id).order("id").range(f, t)),
        fetchAll<Record<string, unknown>>((f, t) => admin.from("referrals").select("full_name, email, message, status, created_at").eq("inviter_id", data.id).order("id").range(f, t)),
        fetchAll<Record<string, unknown>>((f, t) => admin.from("recurring_requests").select("category, title, rhythm, start_date, dates, end_date, paused").eq("user_id", data.id).order("id").range(f, t)),
      ]);
      const { data: preferences, error: prefError } = await admin.from("member_preferences").select("tables_choix, sejours_choix, transferts_choix, dates_membre, member_updated_at").eq("user_id", data.id).maybeSingle();
      if (prefError) throw new Error(prefError.message);
      console.info("[RGPD] export des données", data.id, "par", (context as Ctx).userId);
      return {
        ok: true as const,
        fileName: `art-de-vie-donnees-${String(profile.member_number ?? data.id).replace(/[^A-Za-z0-9]+/g, "-")}.json`,
        content: JSON.stringify({
          exporte_le: new Date().toISOString(),
          profil: profile,
          preferences: preferences ?? null,
          demandes: requests,
          echanges: messages,
          documents: files,
          modifications_demandees: changes,
          propositions: proposals.map((p) => ({ ...p, options: options.filter((o) => o["proposal_id"] === p["id"]) })),
          avis: reviews,
          series_recurrentes: recurring,
          factures: invoices,
          proches: delegates,
          recommandations: referrals,
        }, null, 2),
      };
    } catch (err) {
      console.error("[RGPD] export incomplet", err);
      return { ok: false as const, reason: "L’export n’a pas pu être complété ; aucun fichier n’a été produit. Réessayez." };
    }
  });

/**
 * Droit à l'effacement : un membre désactivé est anonymisé (nom, coordonnées, préférences, échanges, documents, proches,
 * client Mollie). Les factures restent, sans les coordonnées du membre (obligation comptable de conservation).
 */
export const anonymizeMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = (await assertAdmin(context as Ctx)) as any;
    if (data.id === (context as Ctx).userId) return { ok: false as const, reason: "Vous ne pouvez pas anonymiser votre propre compte." };
    const ids = await teamIds(admin);
    if (ids.includes(data.id)) return { ok: false as const, reason: "Ce compte appartient à l’équipe." };
    const { data: profile } = await admin.from("profiles").select("disabled_at, mollie_customer_id").eq("id", data.id).maybeSingle();
    if (!profile) return { ok: false as const, reason: "Membre introuvable." };
    if (!profile.disabled_at) return { ok: false as const, reason: "Désactivez d’abord le compte : son prélèvement est ainsi arrêté." };

    // Ce qui sera supprimé hors de la base, relevé avant l'effacement des lignes.
    let paths: string[] = [];
    let delegateIds: string[] = [];
    try {
      const reqs = await fetchAll<{ id: string }>((f, t) => admin.from("requests").select("id").eq("user_id", data.id).order("id").range(f, t));
      const files = await fetchByIds<{ path: string }>(reqs.map((r) => r.id), (c, f, t) => admin.from("request_files").select("path").in("request_id", c).order("id").range(f, t));
      paths = files.map((f) => f.path);
      const dels = await fetchAll<{ delegate_id: string | null }>((f, t) => admin.from("member_delegates").select("delegate_id").eq("member_id", data.id).order("id").range(f, t));
      delegateIds = [...new Set(dels.map((d) => d.delegate_id).filter((x): x is string => !!x))];
    } catch {
      return { ok: false as const, reason: "Les données du membre n’ont pas pu être relevées ; rien n’a été effacé." };
    }

    // 1) Base d'abord : en cas d'échec, rien n'est perdu.
    const { error } = await admin.rpc("anonymize_member", { _user_id: data.id });
    if (error) return { ok: false as const, reason: "L’anonymisation a échoué ; rien n’a été effacé." };

    // 2) Puis le reste ; un échec est signalé sans remettre en cause l'anonymisation déjà faite.
    const leftovers: string[] = [];
    for (let i = 0; i < paths.length; i += 100) {
      const { error: storageError } = await admin.storage.from("request-files").remove(paths.slice(i, i + 100));
      if (storageError) { leftovers.push("documents"); break; }
    }
    for (const delegateId of delegateIds) {
      // Le compte d'un proche n'est supprimé que s'il n'a plus aucun accès auprès d'un autre membre.
      const { data: other } = await admin.from("member_delegates").select("id").eq("delegate_id", delegateId).limit(1);
      if ((other ?? []).length) continue;
      const { error: delError } = await admin.auth.admin.deleteUser(delegateId);
      if (delError) leftovers.push("comptes des proches");
    }
    const { clearAvatar } = await import("./avatar.server");
    const photo = await clearAvatar(admin, data.id);
    if (!photo.ok) leftovers.push("photo de profil");
    if (profile.mollie_customer_id) {
      try {
        const { mollie } = await import("./mollie.server");
        await mollie(`/customers/${profile.mollie_customer_id}`, { method: "DELETE" });
        await admin.from("profiles").update({ mollie_customer_id: null }).eq("id", data.id);
      } catch (err) {
        if (!String(err).includes("Mollie 404")) leftovers.push("client Mollie");
      }
    }
    if (leftovers.length) return { ok: true as const, warning: `Compte anonymisé. Reste à supprimer à la main : ${[...new Set(leftovers)].join(", ")}.` };
    return { ok: true as const };
  });

// ---- Alertes WhatsApp non parties ----
/** L'équipe a vu la demande ou réglé la cause : l'alerte quitte « À surveiller ». */
export const resolveNotificationFailure = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const { error } = await (admin as any).from("notification_failures").update({ resolved_at: new Date().toISOString() }).eq("id", data.id).is("resolved_at", null);
    if (error) return { ok: false as const, reason: "Le suivi n’a pas pu être enregistré." };
    return { ok: true as const };
  });

// ---- Seconde analyse : prélèvements rejetés ----
/** L'équipe a relancé le membre : le prélèvement rejeté quitte « À surveiller ». */
export const resolvePaymentFailure = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { error } = await admin.from("payment_failures").update({ resolved_at: new Date().toISOString() }).eq("id", data.id).is("resolved_at", null);
    if (error) return { ok: false as const, reason: "Le suivi n’a pas pu être enregistré." };
    return { ok: true as const };
  });

/** Carnet d'adresses (5 décembre) : état de la copie depuis ClickUp, pour l'équipe. */
export const getCarnetStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin } = await assertTeam(context as Ctx);
    const [{ count }, { data: run }, experiences] = await Promise.all([
      carnetClient(admin).from("addresses").select("id", { count: "exact", head: true }),
      carnetClient(admin).from("carnet_sync_runs").select("started_at, finished_at, kept, removed, error").order("id", { ascending: false }).limit(1).maybeSingle(),
      // Migration 0044 : sans la table, aucune expérience n'est comptée.
      carnetClient(admin).from("experiences").select("id", { count: "exact", head: true }),
    ]);
    return {
      count: count ?? 0,
      experiences: experiences.error ? null : experiences.count ?? 0,
      lastRun: (run ?? null) as { started_at: string; finished_at: string | null; kept: number | null; removed: number | null; error: string | null } | null,
    };
  });

export type TeamAddress = {
  id: string; clickup_task_id: string; name: string; category: string; city: string | null; address: string | null;
  price_range: string | null; specialties: string[]; occasions: string[]; website: string | null; instagram?: string | null;
  presentation_fr: string | null; photo_url: string | null; synced_at: string | null;
};

/** Carnet vu par l'équipe (6 décembre) : les adresses telles que les membres les voient, avec le lien ClickUp. */
export const listTeamAddresses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamAddress[]> => {
    const { admin } = await assertTeam(context as Ctx);
    const cols = "id, clickup_task_id, name, category, city, address, price_range, specialties, occasions, website, presentation_fr, photo_path, synced_at";
    const read = (extra: string) => carnetClient(admin).from("addresses").select(cols + extra).order("name", { ascending: true });
    let { data, error } = await read(", instagram");
    if (error && /instagram/i.test(error.message)) ({ data, error } = await read(""));
    if (error) throw new Error("Le carnet n’a pas pu être chargé.");
    const rows = (data ?? []) as unknown as Array<Omit<TeamAddress, "photo_url"> & { photo_path: string | null }>;
    const paths = rows.map((r) => r.photo_path).filter((p): p is string => !!p);
    const signed: Record<string, string> = {};
    if (paths.length) {
      const { data: s } = await admin.storage.from("address-photos").createSignedUrls(paths, 3600);
      for (const x of s ?? []) if (x.path && x.signedUrl) signed[x.path] = x.signedUrl;
    }
    return rows.map(({ photo_path, ...r }) => ({ ...r, photo_url: photo_path ? signed[photo_path] ?? null : null }));
  });

export type TeamExperience = {
  id: string; clickup_task_id: string; name: string; category: string; city: string | null;
  duration: string | null; capacity: string | null; season: string | null;
  presentation_fr: string | null; photo_url: string | null; synced_at: string | null;
};

/** Expériences vues par l'équipe (6 décembre) : telles que les membres les voient ; le prestataire se lit dans ClickUp. */
export const listTeamExperiences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamExperience[]> => {
    const { admin } = await assertTeam(context as Ctx);
    const { data, error } = await carnetClient(admin).from("experiences")
      .select("id, clickup_task_id, name, category, city, duration, capacity, season, presentation_fr, photo_path, synced_at")
      .order("name", { ascending: true });
    // Migration 0044 pas encore passée : liste vide plutôt qu'une erreur.
    if (error) return [];
    const rows = (data ?? []) as unknown as Array<Omit<TeamExperience, "photo_url"> & { photo_path: string | null }>;
    const paths = rows.map((r) => r.photo_path).filter((p): p is string => !!p);
    const signed: Record<string, string> = {};
    if (paths.length) {
      const { data: s } = await admin.storage.from("address-photos").createSignedUrls(paths, 3600);
      for (const x of s ?? []) if (x.path && x.signedUrl) signed[x.path] = x.signedUrl;
    }
    return rows.map(({ photo_path, ...r }) => ({ ...r, photo_url: photo_path ? signed[photo_path] ?? null : null }));
  });

/** Prestataires vus par l'équipe (6 décembre) : lecture directe de ClickUp, rien n'est copié côté membres. */
export const listTeamPrestataires = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertTeam(context as Ctx);
    const { listPrestataires } = await import("./carnet.server");
    try {
      const rows = await listPrestataires();
      return rows === null ? { ok: false as const, reason: "Le jeton ClickUp n’est pas encore enregistré dans Lovable." } : { ok: true as const, rows };
    } catch {
      return { ok: false as const, reason: "ClickUp n’a pas répondu. Réessayez dans un instant." };
    }
  });

/** Copie immédiate du carnet (administrateur). */
export const syncCarnetNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context as Ctx);
    const { syncCarnet } = await import("./carnet.server");
    try {
      const res = await syncCarnet(admin);
      if (res.skipped) return { ok: false as const, reason: "Le jeton ClickUp n’est pas encore enregistré dans Lovable." };
      return { ok: true as const, kept: res.kept, removed: res.removed, photoErrors: res.photoErrors ?? [], experiences: res.experiences ?? null, experienceError: res.experienceError ?? null };
    } catch (err) {
      return { ok: false as const, reason: `La copie a échoué : ${String(err instanceof Error ? err.message : err).slice(0, 120)}` };
    }
  });
