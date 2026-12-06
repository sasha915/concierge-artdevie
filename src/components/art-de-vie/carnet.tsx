import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ChipCount, chipClass, segmentClass, segmentGroupClass } from "./chip";
import { ChevronDown, MapPin } from "lucide-react";
import { addressPhoto, experiencePhoto, offerImage, type Address, type Experience, type Offer } from "@/data/art-de-vie";
import { Photo } from "./cards";
import { offersQuery } from "@/lib/adv-queries";
import { currentCategory } from "@/lib/request-categories";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Nos adresses / Expériences (6 décembre) : deux onglets sous l'entrée « Carnet » du menu, toujours visibles,
 *  même quand une liste est vide (décision de Sasha).
 *  Les offres ne sont plus un onglet : elles passent dans « En ce moment » (OffersNow) et sur les fiches. */
export function CatalogTabs({ active, className }: { active: "adresses" | "experiences" | null; className?: string }) {
  return (
    <nav aria-label={t("Adresses et expériences")} className={cn(segmentGroupClass, "flex w-full md:inline-flex md:w-auto", className)}>
      <Link to="/adresses" aria-current={active === "adresses" ? "page" : undefined} className={segmentClass(active === "adresses", "flex-1 md:flex-none md:px-6")}>
        {t("Nos adresses")}
      </Link>
      <Link to="/experiences" aria-current={active === "experiences" ? "page" : undefined} className={segmentClass(active === "experiences", "flex-1 md:flex-none md:px-6")}>
        {t("Expériences")}
      </Link>
    </nav>
  );
}

/** Partenaire affiché au membre : jamais pour une offre rattachée à une expérience (le prestataire n'est pas nommé). */
export function offerPartner(offer: Pick<Offer, "partner" | "experience_id">): string | null {
  return offer.experience_id ? null : offer.partner || null;
}

/** Lien d'une offre : la fiche qu'elle concerne, sinon la demande pré-remplie. */
function OfferLink({ offer, className, children }: { offer: Offer; className?: string; children: ReactNode }) {
  if (offer.address_id) return <Link to="/adresses/$addressId" params={{ addressId: offer.address_id }} className={className}>{children}</Link>;
  if (offer.experience_id) return <Link to="/experiences/$experienceId" params={{ experienceId: offer.experience_id }} className={className}>{children}</Link>;
  const partner = offerPartner(offer);
  return (
    <Link to="/demandes/nouvelle" search={{ offer: offer.title, category: currentCategory(offer.category), partner: partner ? `${partner} · ${offer.place}` : undefined }} className={className}>
      {children}
    </Link>
  );
}

/**
 * « En ce moment » (6 décembre) : les offres en cours, en tête de « Nos adresses » et d'« Expériences ».
 * Sur les adresses : offres rattachées à une adresse ou à aucune fiche ; sur les expériences : offres rattachées à une expérience ;
 * à l'accueil (« toutes ») : toutes les offres en cours.
 * Sur « Nos adresses » et « Expériences », toujours affichée : sans offre en cours, une ligne l'indique (décision de Sasha, 6 décembre).
 * À l'accueil (hideWhenEmpty, option B du 6 décembre) : le bloc n'apparaît qu'avec au moins une offre.
 * Dès qu'il y a des offres, un lien « Voir toutes les offres » mène à /offres.
 */
export function OffersNow({ scope, className, hideWhenEmpty = false }: { scope: "adresses" | "experiences" | "toutes"; className?: string; hideWhenEmpty?: boolean }) {
  const { data: offers = [], isPending } = useQuery(offersQuery);
  const list = scope === "toutes" ? offers : offers.filter((o) => (scope === "experiences" ? !!o.experience_id : !o.experience_id));
  if (hideWhenEmpty && (isPending || list.length === 0)) return null;
  return (
    <section aria-labelledby={`now-${scope}`} className={cn("mt-4 md:mt-6", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`now-${scope}`} className="eyebrow text-muted-foreground">{t("En ce moment")}</h2>
        {list.length > 0 && <Link to="/offres" className="shrink-0 text-[13px] text-muted-foreground underline underline-offset-4">{t("Voir toutes les offres")}</Link>}
      </div>
      {list.length === 0 && <p className="mt-3 rounded-[20px] border border-foreground/16 px-5 py-4 text-[14px] text-muted-foreground">{t("Pas d’offre en cours pour le moment.")}</p>}
      {list.length > 0 && <ul className="no-scrollbar -mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-1 md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-3">
        {list.map((o) => {
          const partner = offerPartner(o);
          return (
            <li key={o.id} className="w-[78%] shrink-0 md:w-auto">
              <OfferLink offer={o} className="flex h-full items-center gap-4 rounded-[20px] border border-foreground/16 bg-glass p-3 pr-4 text-foreground transition-transform active:scale-[0.99]">
                <Photo src={offerImage(o)} alt={o.title} category={o.category} className="size-16 shrink-0 rounded-[14px]" />
                <span className="min-w-0">
                  <span className="eyebrow block text-[10px] text-muted-foreground">{o.promo}</span>
                  <span className="mt-1.5 block truncate text-[16px] leading-tight tracking-[-0.02em]">{o.title}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">{[partner, o.validity].filter(Boolean).join(" · ")}</span>
                </span>
              </OfferLink>
            </li>
          );
        })}
      </ul>}
    </section>
  );
}

/** Repère sur une fiche : l'offre en cours qui la concerne, s'il y en a une. */
export function OfferOnFiche({ addressId, experienceId }: { addressId?: string; experienceId?: string }) {
  const { data: offers = [] } = useQuery(offersQuery);
  const offer = offers.find((o) => (addressId && o.address_id === addressId) || (experienceId && o.experience_id === experienceId));
  if (!offer) return null;
  return (
    <section className="mt-3 rounded-[24px] border border-foreground/24 bg-glass p-5 text-foreground lg:rounded-[28px] lg:p-7">
      <h2 className="eyebrow text-muted-foreground">{t("En ce moment")}</h2>
      <p className="mt-3 text-[20px] leading-tight tracking-[-0.02em]">{offer.title}</p>
      <p className="mt-1.5 text-[14px] text-muted-foreground">{[offer.promo, offer.validity].filter(Boolean).join(" · ")}</p>
    </section>
  );
}

/** Filtres communs aux adresses et aux offres : catégories en pastilles avec leur nombre, ville en menu déroulant (adresses), résumé du résultat. */
export function CatalogFilters({
  categories,
  category,
  onCategory,
  cities,
  city,
  onCity,
  total,
  all,
  kind = "adresse",
}: {
  categories: Array<{ value: string; count: number }>;
  category: string;
  onCategory: (v: string) => void;
  cities?: string[];
  city?: string;
  onCity?: (v: string) => void;
  total: number;
  all: string;
  kind?: "adresse" | "offre" | "expérience";
}) {
  const cityList = cities ?? [];
  const currentCity = city ?? all;
  const filtered = category !== all || currentCity !== all;
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="no-scrollbar -mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-0.5 md:flex-wrap md:overflow-visible">
          {categories.map(({ value, count }) => {
            const on = category === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => onCategory(value)}
                className={chipClass(on)}
              >
                {t(value)}
                <ChipCount on={on} value={count} />
              </button>
            );
          })}
        </div>
        {onCity && cityList.length > 2 && (
          <label className="relative inline-flex h-10 shrink-0 items-center self-start rounded-full border border-foreground/24 bg-foreground/6 pl-9 pr-9 text-[13px] text-foreground focus-within:ring-2 focus-within:ring-ring md:self-auto">
            <MapPin aria-hidden="true" className="pointer-events-none absolute left-3.5 size-4 text-foreground/70" />
            <span className="sr-only">{t("Ville")}</span>
            <select
              value={currentCity}
              onChange={(e) => onCity(e.target.value)}
              className="h-full appearance-none bg-transparent pr-1 font-medium outline-none"
            >
              {cityList.map((c) => (
                <option key={c} value={c} className="text-black">
                  {c === all ? t("Toutes les villes") : c}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 size-4 text-foreground/70" />
          </label>
        )}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 text-[12px] text-muted-foreground" aria-live="polite">
        <span>
          {kind === "offre"
            ? total > 1 ? t("{n} offres", { n: String(total) }) : t("{n} offre", { n: String(total) })
            : kind === "expérience"
            ? total > 1 ? t("{n} expériences", { n: String(total) }) : t("{n} expérience", { n: String(total) })
            : total > 1 ? t("{n} adresses", { n: String(total) }) : t("{n} adresse", { n: String(total) })}
        </span>
        {filtered && (
          <button type="button" onClick={() => { onCategory(all); onCity?.(all); }} className="underline underline-offset-4 hover:text-foreground">
            {t("Effacer les filtres")}
          </button>
        )}
      </p>
    </div>
  );
}

/** Carte d'une adresse dans la liste. */
export function AddressCard({ address, large = false }: { address: Address; large?: boolean }) {
  const detail = [t(address.category), address.city].filter(Boolean).join(" · ");
  return (
    <Link
      to="/adresses/$addressId"
      params={{ addressId: address.id }}
      className="group flex h-full flex-col overflow-hidden rounded-[24px] bg-panel text-foreground transition-transform active:scale-[0.99] lg:rounded-[28px]"
    >
      {/* 6 décembre : la photo s'étire pour que les cartes d'une même rangée aient la même hauteur, sans vide. */}
      <div className={cn("relative w-full flex-1", large ? "min-h-[300px] md:min-h-[360px]" : "min-h-[200px] md:min-h-[240px]")}>
        <Photo src={addressPhoto(address)} alt={address.name} category={address.category} className="absolute inset-0 h-full w-full" />
      </div>
      <div className="p-4 md:p-5">
        <p className="eyebrow text-muted-foreground">{detail}</p>
        <h2 className="v3-card-title mt-3 text-[26px] leading-[1.05] md:text-[30px]">{address.name}</h2>
        {address.specialties.length > 0 && (
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">{address.specialties.slice(0, 3).join(" · ")}</p>
        )}
      </div>
    </Link>
  );
}

/** Carte d'une expérience dans la liste : ni prestataire, ni prix. */
export function ExperienceCard({ experience, large = false }: { experience: Experience; large?: boolean }) {
  const detail = [t(experience.category), experience.city].filter(Boolean).join(" · ");
  const facts = [experience.duration, experience.capacity, experience.season].filter(Boolean);
  return (
    <Link
      to="/experiences/$experienceId"
      params={{ experienceId: experience.id }}
      className="group flex h-full flex-col overflow-hidden rounded-[24px] bg-panel text-foreground transition-transform active:scale-[0.99] lg:rounded-[28px]"
    >
      <div className={cn("relative w-full flex-1", large ? "min-h-[300px] md:min-h-[360px]" : "min-h-[200px] md:min-h-[240px]")}>
        <Photo src={experiencePhoto(experience)} alt={experience.name} category={experience.category} className="absolute inset-0 h-full w-full" />
      </div>
      <div className="p-4 md:p-5">
        <p className="eyebrow text-muted-foreground">{detail}</p>
        <h2 className="v3-card-title mt-3 text-[26px] leading-[1.05] md:text-[30px]">{experience.name}</h2>
        {facts.length > 0 && <p className="mt-2 text-[13px] leading-5 text-muted-foreground">{facts.join(" · ")}</p>}
      </div>
    </Link>
  );
}

/** Présentation dans la langue du membre, l'autre langue en repli. */
export function presentationOf(address: Pick<Address, "presentation_fr" | "presentation_en">, lang: "fr" | "en"): string | null {
  return lang === "en" ? address.presentation_en || address.presentation_fr : address.presentation_fr || address.presentation_en;
}
