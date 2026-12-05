import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { AppShell, ListHeader } from "@/components/art-de-vie/app-shell";
import { EditorialOfferCard, EmptyState, ErrorState } from "@/components/art-de-vie/cards";
import { CatalogFilters, OffersTabs } from "@/components/art-de-vie/carnet";
import { Skeleton } from "@/components/ui/skeleton";
import { offersQuery } from "@/lib/adv-queries";
import { t, tPair } from "@/lib/i18n";
import { REQUEST_CATEGORIES, currentCategory } from "@/lib/request-categories";

const ALL = "Toutes";
const CATS: readonly string[] = REQUEST_CATEGORIES;

export const Route = createFileRoute("/_authenticated/offres")({ head: () => ({ meta: [{ title: t("Offres privées — Art de Vie") }, { name: "description", content: t("Les offres de nos partenaires, réservées aux membres.") }, ] }), component: Page });

function Page() {
  const [active, setActive] = useState(ALL);
  const { data: offers = [], isLoading, isError, refetch } = useQuery(offersQuery);
  // Mêmes filtres que « Nos adresses » : catégories présentes, avec leur nombre.
  const categories = useMemo(
    () => [{ value: ALL, count: offers.length }, ...CATS.map((c) => ({ value: c, count: offers.filter((o) => currentCategory(o.category) === c).length })).filter((c) => c.count > 0)],
    [offers],
  );
  useEffect(() => {
    if (!categories.some((c) => c.value === active)) setActive(ALL);
  }, [categories, active]);
  const list = active === ALL ? offers : offers.filter((o) => currentCategory(o.category) === active);
  const groups = Array.from({ length: Math.ceil(list.length / 4) }, (_, index) => list.slice(index * 4, index * 4 + 4));
  return <AppShell>
    <div className="md:hidden"><ListHeader eyebrow="Offres" title="Les " italic="offres." introduction="Des offres négociées pour vous par notre maison."><OffersTabs active="offres" className="mb-5" /><CatalogFilters categories={categories} category={active} onCategory={setActive} total={list.length} all={ALL} kind="offre" /></ListHeader></div>
    <div className="hidden md:block"><ListHeader desktop eyebrow="Offres" title="Les " italic="offres." introduction="Des offres négociées pour vous par notre maison."><OffersTabs active="offres" className="mb-5" /><CatalogFilters categories={categories} category={active} onCategory={setActive} total={list.length} all={ALL} kind="offre" /></ListHeader></div>
    {isLoading ? <div className="mt-4 grid grid-cols-2 gap-3 lg:mt-6"><Skeleton className="col-span-2 h-[412px] rounded-card bg-panel" /><Skeleton className="h-[268px] rounded-card bg-panel" /><Skeleton className="h-[268px] rounded-card bg-panel" /></div> : <div className="mt-3 grid gap-3 md:mt-6 md:gap-4">{groups.map((group, groupIndex) => <div key={group[0]?.id ?? groupIndex} className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-12">{group[0] && <div className="col-span-2 lg:col-span-6"><EditorialOfferCard offer={group[0]} variant="hero" /></div>}{group[1] && <div className="lg:col-span-3 lg:h-[520px]"><EditorialOfferCard offer={group[1]} variant="tile" /></div>}{group[2] && <div className="lg:col-span-3 lg:h-[520px]"><EditorialOfferCard offer={group[2]} variant="tile" /></div>}{group[3] && <div className="col-span-2 lg:col-span-12"><EditorialOfferCard offer={group[3]} variant="feature" /></div>}</div>)}</div>}
    {isError && <div className="mt-6"><ErrorState onRetry={() => void refetch()} /></div>}
    {!isLoading && !isError && list.length === 0 && <div className="mt-6"><EmptyState>{t("Aucune offre dans cette catégorie pour le moment.")}</EmptyState></div>}
  </AppShell>;
}
