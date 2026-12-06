import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { AppShell, ListHeader } from "@/components/art-de-vie/app-shell";
import { EmptyState } from "@/components/art-de-vie/cards";
import { CatalogFilters, CatalogTabs, ExperienceCard, OffersNow } from "@/components/art-de-vie/carnet";
import { Skeleton } from "@/components/ui/skeleton";
import { experiencesQuery, profileQuery } from "@/lib/adv-queries";
import { cityFromTimezone, sortForMember } from "@/lib/carnet-rules";
import { REQUEST_CATEGORIES } from "@/lib/request-categories";
import { t } from "@/lib/i18n";

/** Expériences (6 décembre) : prestations composées par la maison, sans nom de prestataire ni prix. */
export const Route = createFileRoute("/_authenticated/experiences/")({
  head: () => ({
    meta: [
      { title: t("Expériences — Art de Vie") },
      { name: "description", content: t("Les expériences que votre conciergerie compose pour ses membres.") },
    ],
  }),
  component: Page,
});

const ALL = "Toutes";

function Page() {
  const { data: experiences = [], isLoading } = useQuery(experiencesQuery);
  const { data: profile } = useQuery(profileQuery);
  const [category, setCategory] = useState(ALL);
  const [city, setCity] = useState(ALL);

  const memberCity = cityFromTimezone(profile?.timezone);
  const inCity = useMemo(() => experiences.filter((e) => city === ALL || e.city === city), [experiences, city]);
  const categories = useMemo(
    () => [
      { value: ALL, count: inCity.length },
      ...REQUEST_CATEGORIES.map((c) => ({ value: c as string, count: inCity.filter((e) => e.category === c).length })).filter((c) => c.count > 0),
    ],
    [inCity],
  );
  const cities = useMemo(() => {
    const names = [...new Set(experiences.map((e) => e.city).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "fr"));
    const ordered = memberCity && names.includes(memberCity) ? [memberCity, ...names.filter((n) => n !== memberCity)] : names;
    return [ALL, ...ordered];
  }, [experiences, memberCity]);
  useEffect(() => {
    if (!categories.some((c) => c.value === category)) setCategory(ALL);
  }, [categories, category]);
  const list = sortForMember(
    experiences.filter((e) => (category === ALL || e.category === category) && (city === ALL || e.city === city)),
    memberCity,
  );

  const header = (desktop: boolean) => (
    <ListHeader
      desktop={desktop}
      eyebrow="Carnet"
      title="Nos "
      italic="expériences."
      introduction="Des moments que nous composons pour nos membres, de la réservation au dernier détail."
    >
      <CatalogTabs active="experiences" className="mb-5" />
      <CatalogFilters
        categories={categories}
        category={category}
        onCategory={setCategory}
        cities={cities}
        city={city}
        onCity={setCity}
        total={list.length}
        all={ALL}
        kind="expérience"
      />
    </ListHeader>
  );

  return (
    <AppShell>
      <div className="md:hidden">{header(false)}</div>
      <div className="hidden md:block">{header(true)}</div>
      <OffersNow scope="experiences" />
      {isLoading ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2 lg:mt-6 lg:grid-cols-3">
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
          <Skeleton className="h-[320px] rounded-[24px] bg-panel" />
        </div>
      ) : (
        <div className="mt-3 grid gap-3 md:mt-6 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {list.map((e, i) => (
            <div key={e.id} className={i === 0 ? "h-full md:col-span-2 lg:col-span-2" : "h-full"}>
              <ExperienceCard experience={e} large={i === 0} />
            </div>
          ))}
        </div>
      )}
      {!isLoading && list.length === 0 && (
        <div className="mt-6">
          <EmptyState>{experiences.length === 0 ? t("Nos premières expériences arrivent bientôt.") : t("Aucune expérience dans cette sélection pour le moment.")}</EmptyState>
        </div>
      )}
    </AppShell>
  );
}
