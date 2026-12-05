import { Link } from "@tanstack/react-router";
import type { Address } from "@/data/art-de-vie";
import { Photo } from "./cards";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Adresses / Offres : deux onglets sous la même entrée « Adresses » du menu, les adresses en premier (5 décembre). */
export function OffersTabs({ active, className }: { active: "offres" | "adresses"; className?: string }) {
  const pill = "inline-flex h-10 items-center rounded-full px-4 text-[14px] font-medium transition-colors";
  return (
    <nav aria-label={t("Offres et adresses")} className={cn("flex gap-2", className)}>
      <Link to="/adresses" aria-current={active === "adresses" ? "page" : undefined} className={cn(pill, active === "adresses" ? "bg-foreground text-primary-deep" : "border border-foreground/30 text-foreground hover:bg-foreground/10")}>
        {t("Nos adresses")}
      </Link>
      <Link to="/offres" aria-current={active === "offres" ? "page" : undefined} className={cn(pill, active === "offres" ? "bg-foreground text-primary-deep" : "border border-foreground/30 text-foreground hover:bg-foreground/10")}>
        {t("Offres privées")}
      </Link>
    </nav>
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
