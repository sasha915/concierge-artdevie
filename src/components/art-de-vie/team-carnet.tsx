import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import { ChipCount, chipClass, segmentClass, segmentGroupClass } from "./chip";
import { Skeleton } from "@/components/ui/skeleton";
import { addressPhoto } from "@/data/art-de-vie";
import { clickupTaskUrl, teamAddressesQuery, teamRoleQuery } from "@/lib/admin-queries";
import { getCarnetStatus, syncCarnetNow, type TeamAddress } from "@/lib/admin.functions";
import { REQUEST_CATEGORIES, currentCategory } from "@/lib/request-categories";
import { cn } from "@/lib/utils";

/** Onglets de l'entrée « Adresses » côté équipe (6 décembre) : le carnet d'abord, les offres ensuite (administrateurs). */
export function TeamCatalogTabs({ active }: { active: "adresses" | "offres" }) {
  const { data: role = null } = useQuery(teamRoleQuery);
  if (role !== "admin") return null;
  return (
    <nav aria-label="Carnet et offres" className={cn(segmentGroupClass, "flex w-full md:inline-flex md:w-auto md:justify-self-start")}>
      <Link to="/admin/adresses" aria-current={active === "adresses" ? "page" : undefined} className={segmentClass(active === "adresses", "flex-1 md:flex-none md:px-6")}>Carnet d’adresses</Link>
      <Link to="/admin/offres" aria-current={active === "offres" ? "page" : undefined} className={segmentClass(active === "offres", "flex-1 md:flex-none md:px-6")}>Offres privées</Link>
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
  async function run() {
    setBusy(true); setMessage(null);
    try {
      const r = await sync();
      setMessage(r.ok ? `${r.kept} adresse(s) visibles des membres${r.removed ? `, ${r.removed} retirée(s)` : ""}.${r.photoErrors.length ? ` Photos non copiées : ${r.photoErrors.join(" ; ")}` : ""}` : r.reason);
      await qc.invalidateQueries({ queryKey: ["admin", "carnet"] });
      await qc.invalidateQueries({ queryKey: ["admin", "addresses"] });
      await qc.invalidateQueries({ queryKey: ["addresses"] });
    } catch { setMessage("La copie a échoué."); }
    finally { setBusy(false); }
  }
  const last = data?.lastRun;
  return <section className="team-panel flex flex-wrap items-center justify-between gap-4 rounded-[28px] p-5">
    <div className="min-w-0">
      <p className="text-[14px] text-primary">
        {isError ? <>État du carnet indisponible. <button type="button" onClick={() => void refetch()} className="underline">Réessayer</button></> : data ? `${data.count} adresse(s) visibles des membres` : "…"}
      </p>
      <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
        Tenu dans ClickUp (Conciergerie › Carnet d’adresses) : seules les adresses « recommandé » cochées « Visible membres » apparaissent, copiées chaque heure.
        {last ? ` Dernière copie : ${new Date(last.started_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}${last.error ? ` (échec : ${last.error})` : ""}.` : ""}
      </p>
      {message && <p role="status" className="mt-2 text-[12px] text-primary">{message}</p>}
    </div>
    {role === "admin" && <button type="button" disabled={busy} onClick={() => void run()} className="h-11 rounded-full bg-primary px-5 text-[13px] font-medium text-primary-foreground disabled:opacity-60">
      {busy ? "Copie en cours…" : "Copier maintenant"}
    </button>}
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
