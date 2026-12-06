import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import { ChipCount, chipClass, segmentClass, segmentGroupClass } from "./chip";
import { Skeleton } from "@/components/ui/skeleton";
import { addressPhoto } from "@/data/art-de-vie";
import { CLICKUP_PRESTATAIRES_URL, clickupTaskUrl, teamAddressesQuery, teamExperiencesQuery, teamPrestatairesQuery, teamRoleQuery } from "@/lib/admin-queries";
import { enableCarnetInstantCopy, getCarnetStatus, syncCarnetNow, type TeamAddress, type TeamExperience } from "@/lib/admin.functions";
import { REQUEST_CATEGORIES, currentCategory } from "@/lib/request-categories";
import { cn } from "@/lib/utils";

/** Onglets de l'entrée « Carnet » côté équipe (6 décembre) : adresses, expériences, prestataires (toute l'équipe), offres (administrateurs). */
export function TeamCatalogTabs({ active }: { active: "adresses" | "experiences" | "prestataires" | "offres" }) {
  const { data: role = null } = useQuery(teamRoleQuery);
  return (
    <nav aria-label="Carnet" className={cn(segmentGroupClass, "no-scrollbar flex w-full overflow-x-auto md:inline-flex md:w-auto md:justify-self-start")}>
      <Link to="/admin/adresses" aria-current={active === "adresses" ? "page" : undefined} className={segmentClass(active === "adresses", "flex-1 md:flex-none md:px-6")}>Adresses</Link>
      <Link to="/admin/experiences" aria-current={active === "experiences" ? "page" : undefined} className={segmentClass(active === "experiences", "flex-1 md:flex-none md:px-6")}>Expériences</Link>
      <Link to="/admin/prestataires" aria-current={active === "prestataires" ? "page" : undefined} className={segmentClass(active === "prestataires", "flex-1 md:flex-none md:px-6")}>Prestataires</Link>
      {role === "admin" && <Link to="/admin/offres" aria-current={active === "offres" ? "page" : undefined} className={segmentClass(active === "offres", "flex-1 md:flex-none md:px-6")}>Offres privées</Link>}
    </nav>
  );
}

/** État de la copie ClickUp → application ; « Copier maintenant » pour les administrateurs. */
export function CarnetStatus() {
  const qc = useQueryClient();
  const { data: role = null } = useQuery(teamRoleQuery);
  const status = useServerFn(getCarnetStatus);
  const sync = useServerFn(syncCarnetNow);
  const { data, isError, refetch } = useQuery({ queryKey: ["admin", "carnet"], queryFn: () => status() });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const enableInstant = useServerFn(enableCarnetInstantCopy);
  async function activate() {
    setBusy(true); setMessage(null);
    try {
      const r = await enableInstant();
      setMessage(r.ok ? "Copie immédiate activée : chaque modification du dossier Carnet dans ClickUp arrive dans l’application dans la minute." : r.reason);
      await qc.invalidateQueries({ queryKey: ["admin", "carnet"] });
    } catch { setMessage("La copie immédiate n’a pas pu être activée."); }
    finally { setBusy(false); }
  }
  async function run() {
    setBusy(true); setMessage(null);
    try {
      const r = await sync();
      setMessage(r.ok ? `${r.kept} adresse(s) visibles des membres${r.removed ? `, ${r.removed} retirée(s)` : ""}${r.experiences !== null ? `, ${r.experiences} expérience(s)` : ""}${r.offers !== null ? `, ${r.offers} offre(s)` : ""}.${r.experienceError ? ` ${r.experienceError}.` : ""}${r.offerError ? ` ${r.offerError}.` : ""}${r.photoErrors.length ? ` Photos non copiées : ${r.photoErrors.join(" ; ")}` : ""}` : r.reason);
      await qc.invalidateQueries({ queryKey: ["admin", "carnet"] });
      await qc.invalidateQueries({ queryKey: ["admin", "addresses"] });
      await qc.invalidateQueries({ queryKey: ["addresses"] });
      await qc.invalidateQueries({ queryKey: ["admin", "experiences"] });
      await qc.invalidateQueries({ queryKey: ["experiences"] });
      await qc.invalidateQueries({ queryKey: ["admin", "offers"] });
      await qc.invalidateQueries({ queryKey: ["offers"] });
    } catch { setMessage("La copie a échoué."); }
    finally { setBusy(false); }
  }
  const last = data?.lastRun;
  return <section className="team-panel flex flex-wrap items-center justify-between gap-4 rounded-[28px] p-5">
    <div className="min-w-0">
      <p className="text-[14px] text-primary">
        {isError ? <>État du carnet indisponible. <button type="button" onClick={() => void refetch()} className="underline">Réessayer</button></> : data ? `${data.count} adresse(s)${data.experiences !== null ? ` et ${data.experiences} expérience(s)` : ""} visibles des membres` : "…"}
      </p>
      <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
        Tenu dans ClickUp (Conciergerie › Carnet) : les adresses « recommandé » et les expériences « prête », « proposée » ou « vendue » cochées « Visible membres » et les offres « publiée » apparaissent{data?.instant ? ", copiées dans la minute qui suit chaque modification (et chaque heure par sécurité)" : ", copiées chaque heure"}. La liste Prestataires reste interne.
        {data?.instant ? ` Copie immédiate active${data.instant.lastEventAt ? ` ; dernier changement reçu le ${new Date(data.instant.lastEventAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}` : ""}.` : ""}
        {last ? ` Dernière copie : ${new Date(last.started_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}${last.error ? ` (échec : ${last.error})` : ""}.` : ""}
      </p>
      {message && <p role="status" className="mt-2 text-[12px] text-primary">{message}</p>}
    </div>
    {role === "admin" && <div className="flex flex-wrap gap-2">
      {data && !data.instant && <button type="button" disabled={busy} onClick={() => void activate()} className="h-11 rounded-full border border-primary px-5 text-[13px] font-medium text-primary disabled:opacity-60">
        Activer la copie immédiate
      </button>}
      <button type="button" disabled={busy} onClick={() => void run()} className="h-11 rounded-full bg-primary px-5 text-[13px] font-medium text-primary-foreground disabled:opacity-60">
        {busy ? "Copie en cours…" : "Copier maintenant"}
      </button>
    </div>}
  </section>;
}

/** Les adresses telles que les membres les voient, filtrables par catégorie et par ville. */
export function TeamCarnet() {
  const { data: addresses = [], isLoading, isError, refetch } = useQuery(teamAddressesQuery);
  const [category, setCategory] = useState("Toutes");
  const [city, setCity] = useState("Toutes");

  const inCity = useMemo(() => addresses.filter((a) => city === "Toutes" || a.city === city), [addresses, city]);
  const categories = useMemo(() => REQUEST_CATEGORIES
    .map((c) => ({ value: c as string, count: inCity.filter((a) => currentCategory(a.category) === c).length }))
    .filter((c) => c.count > 0), [inCity]);
  const cities = useMemo(() => [...new Set(addresses.map((a) => a.city).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "fr")), [addresses]);
  const shown = inCity.filter((a) => category === "Toutes" || currentCategory(a.category) === category);
  const withPhoto = addresses.filter((a) => a.photo_url).length;

  if (isLoading) return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-80 rounded-[24px] bg-primary/10" /><Skeleton className="h-80 rounded-[24px] bg-primary/10" /></div>;
  if (isError) return <div className="team-panel rounded-[28px] p-6 text-[14px]">Le carnet n’a pas pu être chargé. <button type="button" onClick={() => void refetch()} className="underline">Réessayer</button></div>;
  if (addresses.length === 0) return <p className="team-panel rounded-[28px] p-6 text-[14px] text-muted-foreground">Aucune adresse n’est encore visible des membres. Passez une fiche en « recommandé » et cochez « Visible membres » dans ClickUp, puis copiez le carnet.</p>;

  return <div className="grid gap-5">
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Catégorie" className="flex flex-wrap gap-1">
        <button type="button" aria-pressed={category === "Toutes"} onClick={() => setCategory("Toutes")} className={chipClass(category === "Toutes")}>Toutes<ChipCount on={category === "Toutes"} value={inCity.length} /></button>
        {categories.map((c) => <button key={c.value} type="button" aria-pressed={category === c.value} onClick={() => setCategory(c.value)} className={chipClass(category === c.value)}>{c.value}<ChipCount on={category === c.value} value={c.count} /></button>)}
      </div>
      {cities.length > 1 && <label className="ml-auto inline-flex items-center gap-2 text-[13px]"><span className="sr-only">Ville</span>
        <select value={city} onChange={(e) => { setCity(e.target.value); setCategory("Toutes"); }} className="h-9 rounded-full border border-border bg-card px-3 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="Toutes">Toutes les villes</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>}
    </div>
    <p className="text-[12px] text-muted-foreground">
      {shown.length} adresse{shown.length > 1 ? "s" : ""} · {withPhoto === addresses.length ? "toutes avec leur propre photo." : `${withPhoto} sur ${addresses.length} avec leur propre photo, les autres avec la photo d’ambiance de la catégorie.`}
    </p>
    <ul className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {shown.map((a) => <TeamAddressCard key={a.id} address={a} />)}
    </ul>
  </div>;
}

function TeamAddressCard({ address: a }: { address: TeamAddress }) {
  const category = currentCategory(a.category);
  const src = addressPhoto({ photo_url: a.photo_url, category });
  return <li className="team-panel flex min-w-0 flex-col overflow-hidden rounded-[24px]">
    <div className="relative h-44 bg-primary-deep">
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center font-display text-2xl italic text-primary-foreground">{category}</span>}
      <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-medium ${a.photo_url ? "bg-primary text-primary-foreground" : "border border-dashed border-foreground/40 bg-background/80 text-foreground"}`}>{a.photo_url ? "Photo de l’adresse" : "Photo d’ambiance"}</span>
    </div>
    <div className="flex flex-1 flex-col p-5">
      <p className="eyebrow team-mention">{[category, a.price_range].filter(Boolean).join(" · ")}</p>
      <h2 className="mt-2 text-[20px] text-primary">{a.name}</h2>
      {(a.city || a.address) && <p className="mt-1 flex items-start gap-1.5 text-[13px] text-muted-foreground"><MapPin className="mt-0.5 size-3.5 shrink-0" />{a.address ?? a.city}</p>}
      {a.presentation_fr ? <p className="mt-3 line-clamp-4 text-[13px] leading-5">{a.presentation_fr}</p> : <p className="mt-3 text-[13px] italic text-muted-foreground">Pas encore de présentation membres.</p>}
      {(a.specialties.length > 0 || a.occasions.length > 0) && <p className="mt-3 text-[12px] text-muted-foreground">{[...a.specialties, ...a.occasions].join(" · ")}</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <a href={clickupTaskUrl(a.clickup_task_id)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Fiche ClickUp<ExternalLink className="size-3.5" /></a>
        {a.website && <a href={a.website} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Site<ExternalLink className="size-3.5" /></a>}
                {a.instagram && <a href={a.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Instagram<ExternalLink className="size-3.5" /></a>}
      </div>
    </div>
  </li>;
}

/**
 * Expériences vues par l'équipe (6 décembre) : telles que les membres les voient. Le prestataire (« Réalisée par »),
 * le coût et le prix de vente se lisent sur la fiche ClickUp ; ils ne sont jamais copiés dans l'application.
 */
export function TeamExperiences() {
  const { data: experiences = [], isLoading } = useQuery(teamExperiencesQuery);
  if (isLoading) return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-80 rounded-[24px] bg-primary/10" /><Skeleton className="h-80 rounded-[24px] bg-primary/10" /></div>;
  return <div className="grid gap-5">
    <p className="text-[12px] leading-5 text-muted-foreground">
      {experiences.length} expérience{experiences.length > 1 ? "s" : ""} visible{experiences.length > 1 ? "s" : ""} des membres. L’onglet « Expériences » est visible des membres, même vide.
      {" "}Le prestataire de chaque expérience se lit dans le champ « Réalisée par » de sa fiche ClickUp.
    </p>
    {experiences.length === 0
      ? <p className="team-panel rounded-[28px] p-6 text-[14px] text-muted-foreground">Aucune expérience n’est encore visible des membres. Dans ClickUp (Carnet › Expériences), passez une fiche en « prête », choisissez sa catégorie, rédigez ses présentations, cochez « Visible membres », puis copiez le carnet.</p>
      : <ul className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">{experiences.map((e) => <TeamExperienceCard key={e.id} experience={e} />)}</ul>}
  </div>;
}

function TeamExperienceCard({ experience: e }: { experience: TeamExperience }) {
  const category = currentCategory(e.category);
  const src = addressPhoto({ photo_url: e.photo_url, category });
  return <li className="team-panel flex min-w-0 flex-col overflow-hidden rounded-[24px]">
    <div className="relative h-44 bg-primary-deep">
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center font-display text-2xl italic text-primary-foreground">{category}</span>}
      <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-medium ${e.photo_url ? "bg-primary text-primary-foreground" : "border border-dashed border-foreground/40 bg-background/80 text-foreground"}`}>{e.photo_url ? "Photo de l’expérience" : "Photo d’ambiance"}</span>
    </div>
    <div className="flex flex-1 flex-col p-5">
      <p className="eyebrow team-mention">{[category, e.city].filter(Boolean).join(" · ")}</p>
      <h2 className="mt-2 text-[20px] text-primary">{e.name}</h2>
      {[e.duration, e.capacity, e.season].some(Boolean) && <p className="mt-1 text-[13px] text-muted-foreground">{[e.duration, e.capacity, e.season].filter(Boolean).join(" · ")}</p>}
      {e.presentation_fr ? <p className="mt-3 line-clamp-4 text-[13px] leading-5">{e.presentation_fr}</p> : <p className="mt-3 text-[13px] italic text-muted-foreground">Pas encore de présentation membres.</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <a href={clickupTaskUrl(e.clickup_task_id)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Fiche ClickUp (prestataire, prix)<ExternalLink className="size-3.5" /></a>
      </div>
    </div>
  </li>;
}

/**
 * Prestataires vus par l'équipe (6 décembre) : lus en direct dans ClickUp (Carnet › Prestataires), jamais copiés
 * dans l'application ni montrés aux membres. Coordonnées utiles seulement : ni tarifs, ni conditions, ni note interne.
 */
export function TeamPrestataires() {
  const { data, isLoading, isError, refetch } = useQuery(teamPrestatairesQuery);
  const [metier, setMetier] = useState("Tous");
  const [query, setQuery] = useState("");
  const rows = data?.ok ? data.rows : [];
  const metiers = useMemo(() => [...new Set(rows.map((r) => r.metier).filter((m): m is string => !!m))].sort((a, b) => a.localeCompare(b, "fr")), [rows]);
  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => (metier === "Tous" || r.metier === metier) && (!q || [r.name, r.city, r.zone, r.metier].some((v) => v?.toLowerCase().includes(q))));

  if (isLoading) return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-48 rounded-[24px] bg-primary/10" /><Skeleton className="h-48 rounded-[24px] bg-primary/10" /></div>;
  if (isError || (data && !data.ok)) return <div className="team-panel rounded-[28px] p-6 text-[14px]">{data && !data.ok ? data.reason : "Les prestataires n’ont pas pu être chargés."} <button type="button" onClick={() => void refetch()} className="underline">Réessayer</button></div>;

  return <div className="grid gap-5">
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Métier" className="flex flex-wrap gap-1">
        <button type="button" aria-pressed={metier === "Tous"} onClick={() => setMetier("Tous")} className={chipClass(metier === "Tous")}>Tous<ChipCount on={metier === "Tous"} value={rows.length} /></button>
        {metiers.map((m) => <button key={m} type="button" aria-pressed={metier === m} onClick={() => setMetier(m)} className={chipClass(metier === m)}>{m}<ChipCount on={metier === m} value={rows.filter((r) => r.metier === m).length} /></button>)}
      </div>
      <label className="ml-auto"><span className="sr-only">Rechercher un prestataire</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nom, ville, zone…" className="h-9 w-56 rounded-full border border-border bg-card px-4 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      </label>
    </div>
    <p className="text-[12px] leading-5 text-muted-foreground">
      {shown.length} prestataire{shown.length > 1 ? "s" : ""}, lus dans ClickUp (<a href={CLICKUP_PRESTATAIRES_URL} target="_blank" rel="noopener noreferrer" className="underline">Carnet › Prestataires</a>). Liste interne : jamais montrée aux membres. Tarifs et conditions sur la fiche ClickUp.
      {rows.some((r) => !r.metier) ? " Les fiches sans métier apparaissent seulement sous « Tous »." : ""}
    </p>
    <ul className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {shown.map((r) => <li key={r.id} className="team-panel flex min-w-0 flex-col rounded-[24px] p-5">
        <p className="eyebrow team-mention">{[r.metier ?? "Métier à préciser", r.status].filter(Boolean).join(" · ")}</p>
        <h2 className="mt-2 text-[18px] leading-tight text-primary">{r.name}</h2>
        {(r.city || r.zone) && <p className="mt-1 flex items-start gap-1.5 text-[13px] text-muted-foreground"><MapPin className="mt-0.5 size-3.5 shrink-0" />{[r.city, r.zone].filter(Boolean).join(" · ")}</p>}
        <div className="mt-3 grid gap-1 text-[13px]">
          {r.phone && <a href={`tel:${r.phone.replace(/\s/g, "")}`} className="underline-offset-4 hover:underline">{r.phone}</a>}
          {r.email && <a href={`mailto:${r.email}`} className="break-all underline-offset-4 hover:underline">{r.email}</a>}
        </div>
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <a href={clickupTaskUrl(r.id)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Fiche ClickUp<ExternalLink className="size-3.5" /></a>
          {r.website && <a href={r.website} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Site<ExternalLink className="size-3.5" /></a>}
          {r.instagram && <a href={r.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Instagram<ExternalLink className="size-3.5" /></a>}
        </div>
      </li>)}
    </ul>
  </div>;
}
