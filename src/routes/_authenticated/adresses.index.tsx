import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AppShell, ListHeader } from "@/components/art-de-vie/app-shell";
import { EmptyState, ErrorState, Filters } from "@/components/art-de-vie/cards";
import { AddressCard, OffersTabs } from "@/components/art-de-vie/carnet";
import { Skeleton } from "@/components/ui/skeleton";
import { addressesQuery, profileQuery } from "@/lib/adv-queries";
import { cityFromTimezone, sortForMember } from "@/lib/carnet-rules";
import { REQUEST_CATEGORIES } from "@/lib/request-categories";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/adresses/")({
  head: () => ({
    meta: [
      { title: t("Nos adresses — Art de Vie") },
      { name: "description", content: t("Les adresses que votre conciergerie recommande à ses membres.") },
    ],
  }),
  component: Page,
});

const ALL = "Toutes";

function Page() {
  const { data: addresses = [], isLoading, isError, refetch } = useQuery(addressesQuery);
  const { data: profile } = useQuery(profileQuery);
  const [category, setCategory] = useState(ALL);
  const [city, setCity] = useState(ALL);

  const memberCity = cityFromTimezone(profile?.timezone);
  const categories = useMemo(() => [ALL, ...REQUEST_CATEGORIES.filter((c) => addresses.some((a) => a.category === c))], [addresses]);
  const cities = useMemo(() => {
    const names = [...new Set(addresses.map((a) => a.city).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "fr"));
    const ordered = memberCity && names.includes(memberCity) ? [memberCity, ...names.filter((n) => n !== memberCity)] : names;
    return [ALL, ...ordered];
  }, [addresses, memberCity]);
  const list = sortForMember(
    addresses.filter((a) => (category === ALL || a.category === category) && (city === ALL || a.city === city)),
    memberCity,
  );

  const header = (desktop: boolean) => (
    <ListHeader
      desktop={desktop}
      eyebrow="Carnet"
      title="Nos "
      italic="adresses."
      introduction="Les adresses que nous recommandons à nos membres. Nous réservons pour vous."
    >
      <OffersTabs active="adresses" className="mb-4" />
      <Filters values={categories} active={category} onChange={setCategory} dark desktop={desktop} />
      {cities.length > 2 && (
        <div className="mt-2">
          <Filters values={cities} active={city} onChange={setCity} dark desktop={desktop} />
        </div>
      )}
    </ListHeader>
  );

  return (
    <AppShell>
      <div className="md:hidden">{header(false)}</div>
      <div className="hidden md:block">{header(true)}</div>
      {isLoading ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2 lg:mt-6 lg:grid-cols-3">
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
        </div>
      ) : (
        <div className="mt-3 grid gap-3 md:mt-6 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {list.map((a, i) => (
            <div key={a.id} className={i === 0 ? "md:col-span-2 lg:col-span-2" : undefined}>
              <AddressCard address={a} large={i === 0} />
            </div>
          ))}
        </div>
      )}
      {isError && (
        <div className="mt-6">
          <ErrorState onRetry={() => void refetch()} />
        </div>
      )}
      {!isLoading && !isError && list.length === 0 && (
        <div className="mt-6">
          <EmptyState>{t("Aucune adresse dans cette sélection pour le moment.")}</EmptyState>
        </div>
      )}
    </AppShell>
  );
}
