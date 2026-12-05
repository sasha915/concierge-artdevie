import { Link } from "@tanstack/react-router";
import { ChevronDown, MapPin } from "lucide-react";
import type { Address } from "@/data/art-de-vie";
import { Photo } from "./cards";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Adresses / Offres : deux onglets sous la même entrée « Adresses » du menu, les adresses en premier (5 décembre).
 *  Présentés en sélecteur segmenté pour ne pas se confondre avec les filtres. */
export function OffersTabs({ active, className }: { active: "offres" | "adresses"; className?: string }) {
  const seg = "inline-flex h-10 flex-1 items-center justify-center rounded-full px-4 text-[14px] font-medium transition-colors md:flex-none md:px-6";
  return (
    <nav aria-label={t("Offres et adresses")} className={cn("flex w-full rounded-full border border-foreground/20 bg-foreground/6 p-1 md:inline-flex md:w-auto", className)}>
      <Link to="/adresses" aria-current={active === "adresses" ? "page" : undefined} className={cn(seg, active === "adresses" ? "bg-foreground text-primary-deep shadow-sm" : "text-foreground/80 hover:text-foreground")}>
        {t("Nos adresses")}
      </Link>
      <Link to="/offres" aria-current={active === "offres" ? "page" : undefined} className={cn(seg, active === "offres" ? "bg-foreground text-primary-deep shadow-sm" : "text-foreground/80 hover:text-foreground")}>
        {t("Offres privées")}
      </Link>
    </nav>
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
  kind?: "adresse" | "offre";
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
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "bg-primary text-primary-foreground" : "text-foreground/85 hover:bg-foreground/10",
                )}
              >
                {t(value)}
                <span className={cn("min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5", on ? "bg-primary-foreground/20" : "bg-foreground/10 text-foreground/70")}>{count}</span>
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
      className="group block overflow-hidden rounded-[24px] bg-panel text-foreground transition-transform active:scale-[0.99] lg:rounded-[28px]"
    >
      <Photo
        src={address.photo_url ?? undefined}
        alt={address.name}
        category={address.category}
        className={cn("w-full", large ? "h-[300px] md:h-[360px]" : "h-[200px] md:h-[240px]")}
      />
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

/** Présentation dans la langue du membre, l'autre langue en repli. */
export function presentationOf(address: Pick<Address, "presentation_fr" | "presentation_en">, lang: "fr" | "en"): string | null {
  return lang === "en" ? address.presentation_en || address.presentation_fr : address.presentation_fr || address.presentation_en;
}
