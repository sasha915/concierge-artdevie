import { createFileRoute, Link } from "@tanstack/react-router";
import { chipClass } from "@/components/art-de-vie/chip";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { cloneElement, isValidElement, useEffect, useId, useMemo, useState, type ReactElement } from "react";
import { ChevronRight, Mail, Search, UserMinus, UserPlus } from "lucide-react";
import { AdminShell, TeamLoadError } from "@/components/art-de-vie/admin-shell";
import { Avatar } from "@/components/art-de-vie/avatar";
import { useAvatarUrls } from "@/components/art-de-vie/team-avatars";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/art-de-vie/cards";
import { Title } from "@/components/art-de-vie/v3";
import { membersQuery, type AdminMember } from "@/lib/admin-queries";
import { convertReferral, createDemoMember, createMember, sendMemberInvite, setMemberDisabled } from "@/lib/admin.functions";
import { useNavigate } from "@tanstack/react-router";
import { MEMBER_PLANS, hasAssignedConcierge, withPlan, type MemberPlan } from "@/lib/plan-rules";

export const Route = createFileRoute("/_authenticated/admin/membres/")({ validateSearch: (search: Record<string, unknown>): { nom?: string | undefined; email?: string | undefined; parrainage?: string | undefined } => ({ nom: typeof search["nom"] === "string" ? search["nom"] : undefined, email: typeof search["email"] === "string" ? search["email"] : undefined, parrainage: typeof search["parrainage"] === "string" ? search["parrainage"] : undefined }), head: () => ({ meta: [{ title: "Membres — Équipe Art de Vie" }, { name: "description", content: "Gérez les membres invités de la conciergerie Art de Vie." }, ] }), component: Page });

function Page() {
  const queryClient = useQueryClient();
  const { data: members = [], isLoading, isError, refetch } = useQuery(membersQuery);
  const create = useServerFn(createMember);
  const invite = useServerFn(sendMemberInvite);
  const toggle = useServerFn(setMemberDisabled);
  const navigate = useNavigate();
  const convert = useServerFn(convertReferral);
  const prefill = Route.useSearch();
  const { teamRole } = Route.useRouteContext();
  const isAdmin = teamRole === "admin";

  useEffect(() => {
    if (!prefill.nom && !prefill.email) return;
    setForm((f) => ({ ...f, fullName: prefill.nom ?? f.fullName, email: prefill.email ?? f.email }));
    setOpen(true);
  }, [prefill.nom, prefill.email]);



  const [search, setSearch] = useState("");
  const [, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", plan: "Signature", conciergeReferent: "", conciergeWhatsapp: "" });

  const photos = useAvatarUrls(members.map((m) => m.id));
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => `${m.full_name} ${m.email ?? ""}`.toLowerCase().includes(q));
  }, [members, search]);

  function set(key: keyof typeof form, value: string) { setForm((f) => ({ ...f, [key]: value })); }

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      const r = await create({ data: { ...form, plan: form.plan as MemberPlan } });
      if (!r.ok) { setError(r.reason); return; }
      if (prefill.parrainage) {
        const linked = await convert({ data: { referralId: prefill.parrainage, memberId: r.id } });
        if (!linked.ok) setError(`Membre créé, mais le parrainage n’a pas pu être relié : ${linked.reason}`);
        await queryClient.invalidateQueries({ queryKey: ["admin", "referrals"] });
        await navigate({ to: "/admin/membres"});
      }
      setNotice(`${form.fullName} a été ajouté. Envoyez-lui son email d’invitation.`);
      setForm({ fullName: "", email: "", phone: "", plan: "Signature", conciergeReferent: "", conciergeWhatsapp: "" });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "members"] });
    } catch { setError("La création a échoué. Réessayez."); } finally { setBusy(false); }
  }

  const [actingId, setActingId] = useState<string | null>(null);
  async function sendInvite(m: AdminMember) {
    if (!m.email || actingId) return;
    setError(null); setNotice(null); setActingId(m.id);
    try {
      const r = await invite({ data: { email: m.email } });
      if (r.ok) setNotice(`Email d’invitation envoyé à ${m.email}.`);
      else setError(r.reason);
    } catch { setError("L’email n’a pas pu être envoyé."); } finally { setActingId(null); }
  }

  async function toggleDisabled(m: AdminMember) {
    if (actingId) return;
    if (!m.disabled_at && !window.confirm(`Désactiver ${m.full_name || "ce membre"} ? Son prélèvement automatique sera arrêté et il ne pourra plus se connecter.`)) return;
    setError(null); setNotice(null); setActingId(m.id);
    try {
      const r = await toggle({ data: { id: m.id, disabled: !m.disabled_at } });
      if (!r.ok) { setError(r.reason); return; }
      setNotice(m.disabled_at ? `${m.full_name} a été réactivé.` : `${m.full_name} a été désactivé.`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "members"] });
    } catch { setError("L’opération a échoué."); } finally { setActingId(null); }
  }




  return <AdminShell>
    <header className="mb-[22px] flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="eyebrow team-mention">Membres</p>
        <Title italic="membres." className="mt-3 text-primary lg:text-[clamp(52px,6vw,88px)]">Les </Title>
        <p className="mt-2 text-[13px] text-muted-foreground">Gérez les membres invités, leurs demandes et leurs factures.</p>
      </div>
    </header>

    <div className={`grid min-w-0 gap-6 ${isAdmin ? "lg:grid-cols-12" : ""}`}>
    <div className={`min-w-0 ${isAdmin ? "lg:col-span-8" : ""}`}>
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un membre…" className="h-12 rounded-full border-0 bg-card pl-11" />
    </div>

    {notice && <p className="mt-4 rounded-2xl bg-primary/10 p-4 text-xs leading-5 text-primary">{notice}</p>}
    {error && <p className="mt-4 rounded-2xl border border-primary/25 p-4 text-xs leading-5 text-primary">{error}</p>}


    <section className="mt-[22px]">
      {isLoading ? <div className="grid gap-3 md:grid-cols-2"><Skeleton className="h-44 rounded-card bg-primary/10"/><Skeleton className="h-44 rounded-card bg-primary/10"/><Skeleton className="h-44 rounded-card bg-primary/10"/></div>
        : isError ? <TeamLoadError onRetry={() => void refetch()} />
        : filtered.length === 0 ? <EmptyState>Aucun membre ne correspond à cette recherche.</EmptyState>
        : <div className="grid gap-3 md:grid-cols-2">
            {filtered.map((m) => <article key={m.id} className={`rounded-card p-5 ${m.disabled_at ? "border border-dashed border-border" : "team-panel"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar url={photos[m.id]} name={m.full_name || ""} className="size-12 bg-primary/14 text-[13px] font-semibold text-primary" />
                  <div className="min-w-0">
                    <p className="truncate text-[24px] text-primary">{m.full_name || "Sans nom"}</p>
                    <p className="mt-1 truncate text-[12px] text-muted-foreground">{m.email}</p>
                  </div>
                </div>
                <span className={m.disabled_at ? "shrink-0 rounded-full border border-primary/25 px-3 py-1 text-[10px] font-semibold text-muted-foreground" : "shrink-0 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-semibold text-primary"}>{m.disabled_at ? "Désactivé" : "Actif"}</span>
              </div>
              <p className="mt-3 text-[12px] text-muted-foreground">{m.plan} · {m.member_number}</p>
              <p className="mt-1 text-[12px] text-muted-foreground">{m.requests_count} demande{m.requests_count > 1 ? "s" : ""}{isAdmin ? ` · ${m.invoices_count} facture${m.invoices_count > 1 ? "s" : ""}` : ""}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-primary/10 pt-4">
                {isAdmin && <><Button variant="soft" size="sm" disabled={actingId === m.id} onClick={() => sendInvite(m)}><Mail />Invitation</Button>
                <Button variant="outline" size="sm" disabled={actingId === m.id} onClick={() => toggleDisabled(m)}>{m.disabled_at ? <UserPlus /> : <UserMinus />}{m.disabled_at ? "Réactiver" : "Désactiver"}</Button></>}
                <Button asChild variant="soft" size="sm" className="ml-auto"><Link to="/admin/membres/$memberId" params={{ memberId: m.id }}>Fiche<ChevronRight /></Link></Button>
              </div>
            </article>)}
          </div>}
    </section>
    </div>
    {isAdmin && <div className="min-w-0 lg:col-span-4">
<form id="nouveau-membre" className="team-beige rounded-[28px] p-6 lg:sticky lg:top-6" onSubmit={submitCreate}>
      <p className="eyebrow">Nouveau membre</p>
      <Title as="h2" italic="membre." className="mt-3 text-[40px] leading-none">Créer un </Title>
      <div className="mt-6 grid gap-5">
        <Field label="Nom complet"><Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} required maxLength={80} /></Field>
        <Field label="Adresse email"><Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} required maxLength={160} /></Field>
        <Field label="Téléphone"><Input value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} /></Field>
        <Field label="Formule"><PlanSelect value={form.plan} onChange={(v) => setForm((f) => withPlan(f, v))} /></Field>
        {form.plan === "Club" && <p className="text-[12px] leading-5 text-muted-foreground">Adhésion prise en charge par le club : aucun prélèvement au membre, aucune commission sur ses prestations.</p>}
        {hasAssignedConcierge(form.plan) ? <>
          <Field label="Concierge attribué"><Input value={form.conciergeReferent} onChange={(e) => set("conciergeReferent", e.target.value)} required maxLength={60} /></Field>
          <Field label="WhatsApp du concierge attribué"><Input type="tel" value={form.conciergeWhatsapp} onChange={(e) => set("conciergeWhatsapp", e.target.value)} required pattern="[+0-9 ().-]{8,30}" maxLength={30} /></Field>
        </> : <p className="text-[12px] leading-5 text-muted-foreground">En Essentiel, le concierge est choisi à chaque demande.</p>}
      </div>
      <Button type="submit" variant="primary" size="lg" className="mt-6 w-full" disabled={busy}>{busy ? "Création…" : "Créer le membre"}</Button>
    </form>
    <DemoAccount />
    </div>}
    </div>
  </AdminShell>;
}

/**
 * Compte de démonstration (29 décembre) : pour les vérificateurs d'Apple et de Google. Trois demandes d'exemple,
 * ni alerte WhatsApp ni envoi ClickUp. Le mot de passe se choisit ensuite par l'invitation envoyée depuis la fiche.
 */
function DemoAccount() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const createDemo = useServerFn(createDemoMember);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMessage(null);
    try {
      const r = await createDemo({ data: { email } });
      if (!r.ok) { setMessage(r.reason); return; }
      await queryClient.invalidateQueries({ queryKey: ["admin", "members"] });
      await navigate({ to: "/admin/membres/$memberId", params: { memberId: r.id } });
    } catch { setMessage("Le compte de démonstration n’a pas pu être créé."); }
    finally { setBusy(false); }
  }
  return <form className="team-panel mt-4 rounded-[28px] p-6" onSubmit={submit}>
    <p className="eyebrow">Compte de démonstration</p>
    <p className="mt-3 text-[13px] leading-5 text-muted-foreground">Pour la vérification d’Apple et de Google : un membre fictif avec trois demandes d’exemple, sans alerte WhatsApp ni envoi vers ClickUp. Choisissez ensuite son mot de passe avec « Invitation ».</p>
    <div className="mt-4"><Field label="Adresse email du compte"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={160} placeholder="demo@…" /></Field></div>
    {message && <p role="status" className="mt-3 text-[13px] text-muted-foreground">{message}</p>}
    <Button type="submit" variant="soft" size="lg" className="mt-4 w-full" disabled={busy}>{busy ? "Création…" : "Créer le compte de démonstration"}</Button>
  </form>;
}

/** Libellé relié à son champ (lecteurs d'écran) ; pour un groupe de boutons, le libellé nomme le groupe. */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  if (isValidElement(children) && children.type === Input) {
    const child = children as ReactElement<{ id?: string }>;
    const inputId = child.props.id ?? id;
    return <div className="min-w-0"><Label htmlFor={inputId} className="eyebrow text-muted-foreground">{label}</Label><div className="mt-2 min-w-0">{cloneElement(child, { id: inputId })}</div></div>;
  }
  return <div className="min-w-0" role="group" aria-labelledby={id}><span id={id} className="eyebrow block text-sm font-medium text-muted-foreground">{label}</span><div className="mt-2 min-w-0">{children}</div></div>;
}

export function PlanSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <div className="flex flex-wrap gap-2">
    {MEMBER_PLANS.map((p) => <button key={p} type="button" aria-pressed={value === p} className={chipClass(value === p)} onClick={() => onChange(p)}>{p}</button>)}
  </div>;
}
