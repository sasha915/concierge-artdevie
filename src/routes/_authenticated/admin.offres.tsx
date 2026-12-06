import { createFileRoute, redirect } from "@tanstack/react-router";
import { chipClass } from "@/components/art-de-vie/chip";
import { currentCategory } from "@/lib/request-categories";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AdminShell, TeamLoadError } from "@/components/art-de-vie/admin-shell";
import { TeamCatalogTabs } from "@/components/art-de-vie/team-carnet";
import { Title } from "@/components/art-de-vie/v3";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { imageFor } from "@/data/art-de-vie";
import { adminOffersQuery, teamAddressesQuery, teamExperiencesQuery } from "@/lib/admin-queries";
import { createOffer, updateOffer, setOfferPublished, uploadOfferImage, OFFER_CATEGORIES, type AdminOffer, type OfferInput } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/offres")({
  beforeLoad: ({ context }) => { if (context.teamRole !== "admin") throw redirect({ to: "/admin/adresses" }); },
  head: () => ({ meta: [
    { title: "Offres — Équipe Art de Vie" },
    { name: "description", content: "Créer, modifier, retirer et republier les offres réservées aux membres." },
  ] }),
  component: Page,
});

const empty: OfferInput = { title: "", partner: "", category: "Tables", place: "", promo: "", validity: "", image_url: null, address_id: null, experience_id: null, ends_on: null };

/** Date de fin lisible (« jusqu'au 31 décembre 2026 inclus »). */
function endLabel(d: string | null | undefined): string | null {
  return d ? `jusqu’au ${new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} inclus` : null;
}

function Page() {
  const qc = useQueryClient();
  const { data: offers = [], isLoading, isError, refetch } = useQuery(adminOffersQuery);
  const { data: addresses = [] } = useQuery(teamAddressesQuery);
  const { data: experiences = [] } = useQuery(teamExperiencesQuery);
  const linkName = (o: AdminOffer) => o.address_id ? addresses.find((a) => a.id === o.address_id)?.name : o.experience_id ? experiences.find((e) => e.id === o.experience_id)?.name : null;
  const publish = useServerFn(setOfferPublished);
  const [editing, setEditing] = useState<AdminOffer | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  async function toggle(o: AdminOffer) {
    if (o.published && !window.confirm(`Retirer l’offre « ${o.title} » ? Elle ne sera plus visible des membres.`)) return;
    setBusy(o.id); setNotice(null);
    try {
      const r = await publish({ data: { id: o.id, published: !o.published } });
      setNotice(r.ok ? { ok: true, text: o.published ? "Offre retirée." : "Offre republiée." } : { ok: false, text: r.reason });
      await qc.invalidateQueries({ queryKey: ["admin", "offers"] });
      await qc.invalidateQueries({ queryKey: ["offers"] });
    } catch { setNotice({ ok: false, text: "L’opération a échoué." }); }
    finally { setBusy(null); }
  }

  return <AdminShell>
    <header className="mb-[22px] grid gap-5">
      <div>
        <p className="eyebrow team-mention">Adresses</p>
        <Title italic="offres." className="mt-3 text-primary lg:text-[clamp(52px,6vw,88px)]">Les </Title>
        <p className="mt-2 text-[13px] text-muted-foreground">Privilèges proposés aux membres, publiés ou retirés.</p>
      </div>
      <TeamCatalogTabs active="offres" />
    </header>

    {notice && <p role="status" className={`mb-5 rounded-2xl p-4 text-xs leading-5 text-primary ${notice.ok ? "bg-primary/10" : "border border-primary/25"}`}>{notice.text}</p>}

    {/* Maquette V4 : liste à gauche, formulaire permanent en colonne beige à droite. */}
    <div className="grid min-w-0 gap-6 lg:grid-cols-12">
    <div className="min-w-0 lg:col-span-8">
    {isLoading ? <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-72 rounded-[24px] bg-primary/10" /><Skeleton className="h-72 rounded-[28px] bg-primary/10" /></div>
      : isError ? <TeamLoadError onRetry={() => void refetch()} />
      : offers.length === 0 ? <p className="team-panel rounded-[28px] p-6 text-[14px] text-muted-foreground">Aucune offre pour le moment.</p>
      : <ul className="grid min-w-0 gap-4 sm:grid-cols-2">
        {offers.map((o) => {
          const src = o.preview_url ?? imageFor(o.image_key);
          return <li key={o.id} className={`team-panel flex min-w-0 flex-col overflow-hidden rounded-[24px] ${o.published ? "" : "opacity-70"}`}>
            <div className="relative h-44 bg-primary-deep">{src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center font-display text-2xl italic text-primary-foreground">{currentCategory(o.category)}</span>}
              <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-medium ${o.published ? "bg-primary text-primary-foreground" : "border border-dashed border-foreground/40 bg-background/80 text-foreground"}`}>{o.published ? "Publiée" : "Retirée"}</span></div>
            <div className="flex flex-1 flex-col p-5">
              <p className="eyebrow team-mention">{o.promo}</p>
              <h2 className="mt-2 text-[20px] text-primary">{o.title}</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">{o.partner} · {o.place}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">{currentCategory(o.category)} · {o.validity}</p>
              {(o.address_id || o.experience_id) && <p className="mt-1 text-[13px] text-muted-foreground">{o.address_id ? "Adresse" : "Expérience (partenaire non montré)"} : {linkName(o) ?? "fiche retirée de l’application"}</p>}
              {o.ends_on && <p className="mt-1 text-[13px] text-muted-foreground">{o.ends_on < new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }) ? "Échue, plus visible des membres" : `Visible ${endLabel(o.ends_on)}`}</p>}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Button type="button" variant="outline" size="sm" onClick={() => { setEditing(o); setNotice(null); document.getElementById("offre-form")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Modifier</Button>
                <Button type="button" variant="outline" size="sm" disabled={busy === o.id} onClick={() => toggle(o)}>{o.published ? "Retirer" : "Republier"}</Button>
              </div>
            </div>
          </li>;
        })}
      </ul>}
    </div>
    <div className="min-w-0 lg:col-span-4">
      <OfferForm key={editing === null || editing === "new" ? "new" : editing.id} offer={editing === null || editing === "new" ? null : editing}
        onDone={async (text) => { setEditing(null); setNotice({ ok: true, text }); await qc.invalidateQueries({ queryKey: ["admin", "offers"] }); await qc.invalidateQueries({ queryKey: ["offers"] }); }}
        onCancel={() => setEditing(null)} />
    </div>
    </div>
  </AdminShell>;
}

function OfferForm({ offer, onDone, onCancel }: { offer: AdminOffer | null; onDone: (text: string) => void; onCancel: () => void }) {
  const create = useServerFn(createOffer);
  const update = useServerFn(updateOffer);
  const upload = useServerFn(uploadOfferImage);
  const [form, setForm] = useState<OfferInput>(offer ? { title: offer.title, partner: offer.partner, category: currentCategory(offer.category) as OfferInput["category"], place: offer.place, promo: offer.promo, validity: offer.validity, image_url: offer.image_url, address_id: offer.address_id ?? null, experience_id: offer.experience_id ?? null, ends_on: offer.ends_on ?? null } : empty);
  const { data: addresses = [] } = useQuery(teamAddressesQuery);
  const { data: experiences = [] } = useQuery(teamExperiencesQuery);
  const linkValue = form.address_id ? `a:${form.address_id}` : form.experience_id ? `e:${form.experience_id}` : "";
  function setLink(v: string) {
    setForm((f) => ({ ...f, address_id: v.startsWith("a:") ? v.slice(2) : null, experience_id: v.startsWith("e:") ? v.slice(2) : null }));
  }
  const [preview, setPreview] = useState<string | undefined>(offer ? offer.preview_url ?? imageFor(offer.image_key) : undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof OfferInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Formats acceptés : JPEG, PNG ou WebP."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("La photo dépasse 5 Mo."); return; }
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const r = await upload({ data: fd });
      if (!r.ok) { setError(r.reason); return; }
      setForm((f) => ({ ...f, image_url: r.path }));
      setPreview(r.previewUrl ?? URL.createObjectURL(file));
    } catch { setError("L’envoi de la photo a échoué."); }
    finally { setBusy(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = offer ? await update({ data: { ...form, id: offer.id } }) : await create({ data: form });
      if (!r.ok) { setError(r.reason); return; }
      onDone(offer ? "Offre modifiée." : "Offre créée et publiée.");
    } catch { setError("Vérifiez les champs de l’offre."); }
    finally { setBusy(false); }
  }

  const field = (id: keyof OfferInput, label: string, max = 120) => <div><Label htmlFor={`of-${id}`} className="eyebrow text-muted-foreground">{label}</Label><Input id={`of-${id}`} className="mt-2" required maxLength={max} value={(form[id] as string) ?? ""} onChange={set(id)} /></div>;

  return <form id="offre-form" onSubmit={submit} className="team-beige grid min-w-0 gap-4 rounded-[28px] p-6 lg:sticky lg:top-6">
    <p className="eyebrow">{offer ? "Modifier l’offre" : "Nouvelle offre"}</p>
    <Title as="h2" italic="offre." className="text-[40px] leading-none">{offer ? "Modifier l’" : "Créer une "}</Title>
    {field("title", "Titre")}
    {field("partner", "Partenaire")}
    <div role="group" aria-labelledby="of-category-label"><p id="of-category-label" className="eyebrow text-muted-foreground">Catégorie</p>
      <div className="mt-2 flex flex-wrap gap-2">{OFFER_CATEGORIES.map((c) => <button key={c} type="button" aria-pressed={form.category === c} onClick={() => setForm((f) => ({ ...f, category: c }))} className={chipClass(form.category === c)}>{c}</button>)}</div></div>
    {field("place", "Lieu")}
    {field("promo", "Avantage", 80)}
    {field("validity", "Validité", 80)}
    <div>
      <Label htmlFor="of-link" className="eyebrow text-muted-foreground">Fiche concernée</Label>
      <select id="of-link" value={linkValue} onChange={(e) => setLink(e.target.value)} className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <option value="">Aucune (offre générale)</option>
        {addresses.length > 0 && <optgroup label="Adresses">{addresses.map((a) => <option key={a.id} value={`a:${a.id}`}>{a.name}</option>)}</optgroup>}
        {experiences.length > 0 && <optgroup label="Expériences">{experiences.map((x) => <option key={x.id} value={`e:${x.id}`}>{x.name}</option>)}</optgroup>}
      </select>
      <p className="mt-1.5 text-[12px] text-muted-foreground">L’offre s’affiche sur cette fiche et mène vers elle. Rattachée à une expérience, le partenaire n’est jamais montré aux membres.</p>
    </div>
    <div>
      <Label htmlFor="of-ends" className="eyebrow text-muted-foreground">Date de fin</Label>
      <Input id="of-ends" type="date" className="mt-2" value={form.ends_on ?? ""} onChange={(e) => setForm((f) => ({ ...f, ends_on: e.target.value || null }))} />
      <p className="mt-1.5 text-[12px] text-muted-foreground">Facultative : l’offre disparaît d’elle-même le lendemain.</p>
    </div>
    <div className="min-w-0">
      <p className="eyebrow text-muted-foreground">Photo</p>
      {preview && <div className="mt-2 h-40 overflow-hidden rounded-[18px]"><img src={preview} alt="Aperçu de la photo" className="h-full w-full object-cover" /></div>}
      <label htmlFor="of-photo" className="mt-2 flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-dashed border-border px-4 text-[14px] font-medium hover:bg-primary/10 focus-within:ring-2 focus-within:ring-ring">{preview ? "Changer la photo" : "Ajouter une photo"}<input id="of-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={busy} className="sr-only" /></label>
      <p className="mt-1.5 text-[12px] text-muted-foreground">JPEG, PNG ou WebP, 5 Mo au plus.</p>
    </div>
    {error && <p role="alert" className="text-[13px] text-destructive">{error}</p>}
    <div className="grid gap-2">
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>{offer ? "Enregistrer" : "Publier l’offre"}</Button>
      {offer && <Button type="button" variant="outline" size="lg" className="w-full" onClick={onCancel}>Annuler</Button>}
    </div>
  </form>;
}
