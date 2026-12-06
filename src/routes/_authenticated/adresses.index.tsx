import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { AppShell, ListHeader } from "@/components/art-de-vie/app-shell";
import { EmptyState, ErrorState } from "@/components/art-de-vie/cards";
import { AddressCard, CatalogFilters, CatalogTabs, OffersNow } from "@/components/art-de-vie/carnet";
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
  // Nombre d'adresses par catégorie, dans la ville choisie.
  const inCity = useMemo(() => addresses.filter((a) => city === ALL || a.city === city), [addresses, city]);
  const categories = useMemo(
    () => [
      { value: ALL, count: inCity.length },
      ...REQUEST_CATEGORIES.map((c) => ({ value: c as string, count: inCity.filter((a) => a.category === c).length })).filter((c) => c.count > 0),
    ],
    [inCity],
  );
  const cities = useMemo(() => {
    const names = [...new Set(addresses.map((a) => a.city).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "fr"));
    const ordered = memberCity && names.includes(memberCity) ? [memberCity, ...names.filter((n) => n !== memberCity)] : names;
    return [ALL, ...ordered];
  }, [addresses, memberCity]);
  // Une catégorie absente de la ville choisie n'a plus de pastille : on revient à « Toutes ».
  useEffect(() => {
    if (!categories.some((c) => c.value === category)) setCategory(ALL);
  }, [categories, category]);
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
      <CatalogTabs active="adresses" className="mb-5" />
      <CatalogFilters
        categories={categories}
        category={category}
        onCategory={setCategory}
        cities={cities}
        city={city}
        onCity={setCity}
        total={list.length}
        all={ALL}
      />
    </ListHeader>
  );

  return (
    <AppShell>
      <div className="md:hidden">{header(false)}</div>
      <div className="hidden md:block">{header(true)}</div>
      <OffersNow scope="adresses" />
      {isLoading ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2 lg:mt-6 lg:grid-cols-3">
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
        </div>
      ) : (
        <div className="mt-3 grid gap-3 md:mt-6 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {list.map((a, i) => (
            <div key={a.id} className={i === 0 ? "h-full md:col-span-2 lg:col-span-2" : "h-full"}>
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
