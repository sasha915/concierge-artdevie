import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/art-de-vie/admin-shell";
import { CarnetStatus, TeamCarnet, TeamCatalogTabs } from "@/components/art-de-vie/team-carnet";
import { Title } from "@/components/art-de-vie/v3";

/** Carnet d'adresses côté équipe (6 décembre) : lisible par toute l'équipe, tenu dans ClickUp. */
export const Route = createFileRoute("/_authenticated/admin/adresses")({
  head: () => ({ meta: [
    { title: "Adresses — Équipe Art de Vie" },
    { name: "description", content: "Le carnet d’adresses tel que les membres le voient, tenu dans ClickUp." },
  ] }),
  component: Page,
});

function Page() {
  return <AdminShell>
    <header className="mb-[22px] grid gap-5">
      <div>
        <p className="eyebrow team-mention">Adresses</p>
        <Title italic="adresses." className="mt-3 text-primary lg:text-[clamp(52px,6vw,88px)]">Nos </Title>
        <p className="mt-2 text-[13px] text-muted-foreground">Les adresses recommandées, telles que les membres les voient.</p>
      </div>
      <TeamCatalogTabs active="adresses" />
    </header>
    <div className="grid gap-6">
      <CarnetStatus />
      <TeamCarnet />
    </div>
  </AdminShell>;
}
