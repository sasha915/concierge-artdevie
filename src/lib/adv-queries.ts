import { carnetClient } from "./carnet-client";
import { currentCategory } from "./request-categories";
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Address, Experience, Invoice, Offer, Profile, Referral, RequestItem } from "@/data/art-de-vie";
import { isOfferCurrent } from "./carnet-rules";
import { todayParis } from "./billing-webhook-rules";

export const requestsQuery = queryOptions({
  queryKey: ["requests"],
  queryFn: async (): Promise<RequestItem[]> => {
    const { data, error } = await supabase
      .from("requests")
      .select("id, category, status, title, description, scheduled_date, scheduled_time, guests, concierge, image_key, team_reply, team_reply_at, created_at, delegate:member_delegates(full_name)")
      .order("scheduled_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return ((data ?? []) as unknown as RequestItem[]).map((r) => ({ ...r, category: currentCategory(r.category) }));
  },
});

export const offersQuery = queryOptions({
  queryKey: ["offers"],
  queryFn: async (): Promise<Offer[]> => {
    const cols = "id, category, promo, title, partner, place, validity, image_key, image_url";
    const read = (extra: string) => carnetClient(supabase).from("offers").select(cols + extra).eq("published", true).order("sort_order", { ascending: true });
    // Rattachement et date de fin : migration 0044 ; sans elle, les offres se lisent comme avant.
    let { data, error } = await read(", address_id, experience_id, ends_on");
    if (error) ({ data, error } = await read(""));
    if (error) throw error;
    const today = todayParis();
    const rows = ((data ?? []) as unknown as Array<Offer & { image_url: string | null }>).filter((o) => isOfferCurrent(o, today));
    const paths = rows.map((o) => o.image_url).filter((p): p is string => !!p);
    const signed: Record<string, string> = {};
    if (paths.length) {
      const { data: s } = await supabase.storage.from("offer-images").createSignedUrls(paths, 3600);
      for (const x of s ?? []) if (x.path && x.signedUrl) signed[x.path] = x.signedUrl;
    }
    return rows.map((o) => ({ ...o, category: currentCategory(o.category), image_url: o.image_url ? signed[o.image_url] ?? null : null })) as Offer[];
  },
});

/** Carnet d'adresses (5 décembre) : adresses recommandées, photos en liens signés d'une heure. */
export const addressesQuery = queryOptions({
  queryKey: ["addresses"],
  queryFn: async (): Promise<Address[]> => {
    const cols = "id, name, category, city, address, latitude, longitude, specialties, occasions, price_range, website, presentation_fr, presentation_en, photo_path";
    const read = (extra: string) => carnetClient(supabase).from("addresses").select(cols + extra).order("name", { ascending: true });
    // Le lien Instagram arrive avec la migration 0043 : sans la colonne, on lit le reste.
    let { data, error } = await read(", instagram");
    if (error && /instagram/i.test(error.message)) ({ data, error } = await read(""));
    if (error) throw error;
    const rows = (data ?? []) as unknown as Array<Omit<Address, "photo_url"> & { photo_path: string | null }>;
    const paths = rows.map((a) => a.photo_path).filter((p): p is string => !!p);
    const signed: Record<string, string> = {};
    if (paths.length) {
      const { data: s } = await supabase.storage.from("address-photos").createSignedUrls(paths, 3600);
      for (const x of s ?? []) if (x.path && x.signedUrl) signed[x.path] = x.signedUrl;
    }
    return rows.map(({ photo_path, ...a }) => ({ ...a, photo_url: photo_path ? signed[photo_path] ?? null : null }));
  },
});

/** Expériences (6 décembre) : prestations de la maison, photos en liens signés d'une heure ; liste vide tant que 0044 n'est pas passée. */
export const experiencesQuery = queryOptions({
  queryKey: ["experiences"],
  queryFn: async (): Promise<Experience[]> => {
    const { data, error } = await carnetClient(supabase)
      .from("experiences")
      .select("id, name, category, city, address, latitude, longitude, duration, capacity, season, occasions, presentation_fr, presentation_en, photo_path")
      .order("name", { ascending: true });
    if (error) return [];
    const rows = (data ?? []) as unknown as Array<Omit<Experience, "photo_url"> & { photo_path: string | null }>;
    const paths = rows.map((a) => a.photo_path).filter((p): p is string => !!p);
    const signed: Record<string, string> = {};
    if (paths.length) {
      const { data: s } = await supabase.storage.from("address-photos").createSignedUrls(paths, 3600);
      for (const x of s ?? []) if (x.path && x.signedUrl) signed[x.path] = x.signedUrl;
    }
    return rows.map(({ photo_path, ...a }) => ({ ...a, photo_url: photo_path ? signed[photo_path] ?? null : null }));
  },
});

export const invoicesQuery = queryOptions({
  queryKey: ["invoices"],
  queryFn: async (): Promise<Invoice[]> => {
    const { data, error } = await supabase
      .from("invoices")
      .select("id, number, kind, issued_on, amount_cents, status, request_id, service_cents, commission_cents, commission_rate")
      .order("issued_on", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Invoice[];
  },
});

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: async (): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "id, full_name, email, phone, plan, role_label, concierge_referent, concierge_whatsapp, member_number, member_since, valid_until, notify_requests, notify_offers, notify_messages, language, timezone",
      )
      .maybeSingle();
    if (error) throw error;
    return (data ?? null) as Profile | null;
  },
});

export const referralsQuery = queryOptions({
  queryKey: ["referrals"],
  queryFn: async (): Promise<Referral[]> => {
    const { data, error } = await supabase
      .from("referrals")
      .select("id, full_name, email, status, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Referral[];
  },
});

/** Demandes ayant au moins une notification non lue (changement de statut, réponse publiée). */
export const unreadRequestNotificationsQuery = queryOptions({
  queryKey: ["notifications", "unread"],
  queryFn: async (): Promise<string[]> => {
    const { data, error } = await supabase.from("member_notifications").select("request_id").is("read_at", null);
    if (error) return [];
    return [...new Set((data ?? []).flatMap((n) => (n.request_id ? [n.request_id] : [])))];
  },
  staleTime: 30_000,
});

export type MemberMessage = { id: string; author_id: string | null; author_role: "membre" | "équipe"; body: string; created_at: string };

/** Échanges d'une demande du membre (RLS : ses seules demandes). */
export const requestMessagesQuery = (requestId: string) => queryOptions({
  queryKey: ["requests", requestId, "messages"],
  queryFn: async (): Promise<MemberMessage[]> => {
    const { data, error } = await supabase
      .from("request_messages")
      .select("id, author_id, author_role, body, created_at")
      .eq("request_id", requestId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as MemberMessage[];
  },
  refetchInterval: 30_000,
});

export type MemberFile = { id: string; name: string; mime: string; size: number; created_at: string };
export const requestFilesMemberQuery = (requestId: string) => queryOptions({
  queryKey: ["requests", requestId, "files"],
  queryFn: async (): Promise<MemberFile[]> => {
    const { data, error } = await supabase.from("request_files").select("id, name, mime, size, created_at").eq("request_id", requestId).order("created_at");
    if (error) throw error;
    return (data ?? []) as MemberFile[];
  },
});

export type MemberChange = { id: string; kind: string; body: string; status: string; created_at: string; decided_at: string | null };
export const requestChangesMemberQuery = (requestId: string) => queryOptions({
  queryKey: ["requests", requestId, "changes"],
  queryFn: async (): Promise<MemberChange[]> => {
    const { data, error } = await supabase.from("request_changes").select("id, kind, body, status, created_at, decided_at").eq("request_id", requestId).order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as MemberChange[];
  },
});

export type MemberReview = { rating: string; comment: string; created_at: string };
export const requestReviewMemberQuery = (requestId: string) => queryOptions({
  queryKey: ["requests", requestId, "review"],
  queryFn: async (): Promise<MemberReview | null> => {
    const { data, error } = await supabase.from("request_reviews").select("rating, comment, created_at").eq("request_id", requestId).maybeSingle();
    if (error) throw error;
    return (data ?? null) as MemberReview | null;
  },
});

export type MemberProposal = { id: string; status: string; created_at: string; options: Array<{ id: string; label: string; detail: string; estimate_cents: number | null; chosen: boolean; sort_order: number }> };
/** Dernière proposition de la demande, avec ses options (RLS : ses seules demandes). */
export const requestProposalMemberQuery = (requestId: string) => queryOptions({
  queryKey: ["requests", requestId, "proposal"],
  queryFn: async (): Promise<MemberProposal | null> => {
    const { data, error } = await supabase
      .from("request_proposals")
      .select("id, status, created_at, options:request_proposal_options(id, label, detail, estimate_cents, chosen, sort_order)")
      .eq("request_id", requestId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const p = data as unknown as MemberProposal;
    return { ...p, options: [...(p.options ?? [])].sort((a, b) => a.sort_order - b.sort_order) };
  },
});

export type MemberRecurring = { id: string; category: string; title: string; rhythm: string; start_date: string | null; dates: string[]; end_date: string | null; paused: boolean; last_occurrence: string | null; scheduled_time: string | null };
export const recurringRequestsQuery = queryOptions({
  queryKey: ["recurring"],
  queryFn: async (): Promise<MemberRecurring[]> => {
    const { data, error } = await supabase
      .from("recurring_requests")
      .select("id, category, title, rhythm, start_date, dates, end_date, paused, last_occurrence, scheduled_time")
      .order("created_at");
    if (error) throw error;
    return (data ?? []) as MemberRecurring[];
  },
});

// ---- Lot 6.4 ----
export const welcomeQuery = queryOptions({
  queryKey: ["welcome"],
  queryFn: () => import("./messages.functions").then(({ getMyWelcome }) => getMyWelcome()),
  staleTime: 5 * 60_000,
});

/** Demandes du membre retenues pour le relevé : Confirmées ou Terminées, dotées d'un montant. */
export const statementSourceQuery = queryOptions({
  queryKey: ["statement-source"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("requests")
      .select("id, title, status, amount_cents, scheduled_date, created_at, invoice:invoices(amount_cents, status)")
      .in("status", ["Confirmée", "Terminée"]);
    if (error) throw error;
    return (data ?? []) as unknown as import("./member-rules").StatementSource[];
  },
});

/** Tarif de la formule du membre (table membership_plans). */
export const planQuery = (name: string | null | undefined) => queryOptions({
  queryKey: ["plan", name ?? ""],
  enabled: !!name,
  queryFn: async () => {
    const { data, error } = await supabase.from("membership_plans").select("name, price_cents, period, min_commitment_months").eq("name", name ?? "").maybeSingle();
    if (error) throw error;
    return data as { name: string; price_cents: number; period: "an" | "mois"; min_commitment_months: number | null } | null;
  },
});

// ---- Lot 5.4 : proches autorisés ----

export type MyDelegate = { id: string; full_name: string; email: string; relation: string | null; status: string; invited_at: string; delegate_id: string | null };
/** Proches du membre (RLS : ses seuls proches). */
export const myDelegatesQuery = queryOptions({
  queryKey: ["delegates"],
  queryFn: async (): Promise<MyDelegate[]> => {
    const { data, error } = await supabase
      .from("member_delegates")
      .select("id, full_name, email, relation, status, invited_at, delegate_id")
      .order("invited_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as MyDelegate[];
  },
});

/** Hotline WhatsApp de la conciergerie, pour les membres hors Signature. */
export const hotlineQuery = queryOptions({
  queryKey: ["hotline"],
  queryFn: () => import("./hotline.functions").then(({ getHotline }) => getHotline()),
  staleTime: 30 * 60_000,
});

/** Délégation du compte connecté, s'il est le proche d'un membre ; vérifiée côté serveur. */
export const delegationQuery = queryOptions({
  queryKey: ["delegation"],
  queryFn: () => import("./delegates.functions").then(({ getMyDelegation }) => getMyDelegation()),
  staleTime: 5 * 60_000,
});

export const delegateRequestsQuery = queryOptions({
  queryKey: ["delegate-requests"],
  queryFn: () => import("./delegates.functions").then(({ listDelegateRequests }) => listDelegateRequests()),
});

export const delegateRequestQuery = (requestId: string) => queryOptions({
  queryKey: ["delegate-requests", requestId],
  queryFn: () => import("./delegates.functions").then(({ getDelegateRequest }) => getDelegateRequest({ data: { requestId } })),
  refetchInterval: 30_000,
});
