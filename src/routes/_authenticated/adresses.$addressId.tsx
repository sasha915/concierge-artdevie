import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ExternalLink, Instagram, MapPin } from "lucide-react";
import { AppShell, TopBar } from "@/components/art-de-vie/app-shell";
import { EmptyState, ErrorState, Photo } from "@/components/art-de-vie/cards";
import { OfferOnFiche, presentationOf } from "@/components/art-de-vie/carnet";
import { PillAction } from "@/components/art-de-vie/v3";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { addressesQuery } from "@/lib/adv-queries";
import { addressPhoto } from "@/data/art-de-vie";
import { useLang, t } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/adresses/$addressId")({
  head: () => ({ meta: [{ title: t("Adresse — Art de Vie") }, { name: "description", content: t("Une adresse recommandée par votre conciergerie.") }] }),
  component: Page,
});

function mapLink(a: { name: string; address: string | null; latitude: number | null; longitude: number | null }): string | null {
  if (a.latitude !== null && a.longitude !== null) return `https://www.google.com/maps/search/?api=1&query=${a.latitude},${a.longitude}`;
  if (a.address) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.name}, ${a.address}`)}`;
  return null;
}

function Page() {
  const { addressId } = Route.useParams();
  const lang = useLang();
  const { data: addresses = [], isLoading, isError, refetch } = useQuery(addressesQuery);
  const a = addresses.find((x) => x.id === addressId);

  if (!a)
    return (
      <AppShell>
        <TopBar />
        <div className="mt-6">
          {isLoading ? <Skeleton className="h-[452px] rounded-[28px] bg-panel" /> : isError ? <ErrorState onRetry={() => void refetch()} /> : <EmptyState>{t("Cette adresse n’est plus dans notre carnet.")}</EmptyState>}
        </div>
      </AppShell>
    );

  const text = presentationOf(a, lang);
  const map = mapLink(a);
  const tags = [...a.specialties, ...a.occasions];
  const words = a.name.split(" ");

  return (
    <AppShell nav={false}>
      <div className="hidden md:mb-4 md:block lg:mb-5">
        <TopBar />
      </div>
      <div className="mx-auto max-w-[760px] md:max-w-none lg:grid lg:grid-cols-12 lg:items-start lg:gap-4">
        <div className="min-w-0 lg:col-span-8">
          <section className="relative -mx-2 -mt-3 h-[452px] overflow-hidden rounded-[28px] bg-panel text-foreground sm:mx-0 sm:mt-0 md:h-[420px] lg:h-[460px]">
            <Photo src={addressPhoto(a)} alt={a.name} category={a.category} hero className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-x-4 top-4 flex items-center justify-between lg:inset-x-5 lg:top-5">
              <Button asChild variant="ghost" size="icon" className="dark-glass text-foreground hover:bg-primary-deep/70 md:hidden">
                <Link to="/adresses" aria-label={t("Retour")}>
                  <ChevronLeft />
                </Link>
              </Button>
              <Link to="/adresses" className="dark-glass hidden h-11 items-center gap-2 rounded-full px-4 text-[15px] md:inline-flex lg:h-10 lg:text-[14px]">
                <ChevronLeft className="size-4" />
                {t("Nos adresses")}
              </Link>
              <span className="dark-glass inline-flex h-[30px] items-center rounded-full px-3 text-[11px] font-semibold uppercase tracking-[0.13em]">{t(a.category)}</span>
            </div>
            <div className="absolute inset-x-5 bottom-5 md:inset-x-7 md:bottom-7 lg:inset-x-6 lg:bottom-6">
              <h1 className="v3-heading max-w-[620px] text-[43px] leading-[1.02] md:text-[64px] lg:text-[clamp(48px,4.6vw,68px)]">
                {words.length > 1 ? <>{words.slice(0, -1).join(" ")}{" "}<em className="font-display font-normal">{words.at(-1)}</em></> : <em className="font-display font-normal">{a.name}</em>}
              </h1>
              {a.city && <p className="mt-3 text-[15px] text-muted-foreground lg:text-[16px]">{a.city}</p>}
            </div>
          </section>
          {text && (
            <section className="mt-3 rounded-[24px] bg-panel p-5 text-foreground lg:rounded-[28px] lg:p-7">
              <h2 className="eyebrow text-muted-foreground">{t("Notre regard")}</h2>
              <p className="mt-4 whitespace-pre-line text-[16px] leading-7 lg:text-[17px]">{text}</p>
            </section>
          )}
          <OfferOnFiche addressId={a.id} />
          {tags.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label={t("Spécialités et occasions")}>
              {tags.map((tag) => (
                <li key={tag} className="rounded-full border border-foreground/24 px-3.5 py-1.5 text-[13px] text-foreground">{tag}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 lg:col-span-4">
          <section className="mt-3 rounded-[24px] bg-panel px-5 pb-1.5 pt-5 text-primary lg:mt-0 lg:rounded-[28px] lg:px-7 lg:pt-7">
            <h2 className="eyebrow text-primary">{t("Détails")}</h2>
            <dl className="mt-3.5 divide-y divide-foreground/16 border-t border-foreground/16 text-[14px]">
              <div className="flex justify-between gap-4 py-3.5"><dt className="text-muted-foreground">{t("Catégorie")}</dt><dd className="text-right">{t(a.category)}</dd></div>
              {a.city && <div className="flex justify-between gap-4 py-3.5"><dt className="text-muted-foreground">{t("Ville")}</dt><dd className="text-right">{a.city}</dd></div>}
              {a.price_range && <div className="flex justify-between gap-4 py-3.5"><dt className="text-muted-foreground">{t("Gamme")}</dt><dd className="text-right">{a.price_range}</dd></div>}
              {a.address && <div className="flex justify-between gap-4 py-3.5"><dt className="text-muted-foreground">{t("Adresse")}</dt><dd className="max-w-[60%] text-right">{a.address}</dd></div>}
            </dl>
            <div className="flex flex-wrap gap-2 py-4">
              {map && (
                <a href={map} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full border border-foreground/24 px-4 text-[13px] text-foreground hover:bg-foreground/10">
                  <MapPin className="size-4" aria-hidden="true" />
                  {t("Voir le plan")}
                </a>
              )}
              {a.website && (
                <a href={a.website} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full border border-foreground/24 px-4 text-[13px] text-foreground hover:bg-foreground/10">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {t("Site de l’adresse")}
                </a>
              )}
              {a.instagram && (
                <a href={a.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full border border-foreground/24 px-4 text-[13px] text-foreground hover:bg-foreground/10">
                  <Instagram className="size-4" aria-hidden="true" />
                  Instagram
                </a>
              )}
            </div>
          </section>
          <div className="mt-6 lg:mt-3">
            <PillAction asChild className="w-full">
              <Link to="/demandes/nouvelle" search={{ offer: undefined, category: a.category, address: a.id }}>
                {t("Réserver avec votre conciergerie")}
              </Link>
            </PillAction>
            <p className="mt-3 px-2 text-[12px] leading-5 text-muted-foreground">{t("Nous nous occupons de la réservation et revenons vers vous pour la confirmer.")}</p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
