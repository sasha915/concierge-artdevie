import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/art-de-vie/admin-shell";
import { CarnetStatus, TeamCatalogTabs, TeamExperiences } from "@/components/art-de-vie/team-carnet";
import { Title } from "@/components/art-de-vie/v3";

/** Expériences côté équipe (6 décembre) : lisibles par toute l'équipe, tenues dans ClickUp (Carnet › Expériences). */
export const Route = createFileRoute("/_authenticated/admin/experiences")({
  head: () => ({ meta: [
    { title: "Expériences — Équipe Art de Vie" },
    { name: "description", content: "Les expériences telles que les membres les voient, tenues dans ClickUp." },
  ] }),
  component: Page,
});

function Page() {
  return <AdminShell>
    <header className="mb-[22px] grid gap-5">
      <div>
        <p className="eyebrow team-mention">Adresses</p>
        <Title italic="expériences." className="mt-3 text-primary lg:text-[clamp(52px,6vw,88px)]">Nos </Title>
        <p className="mt-2 text-[13px] text-muted-foreground">Les expériences composées par la maison, telles que les membres les voient, sans prestataire ni prix.</p>
      </div>
      <TeamCatalogTabs active="experiences" />
    </header>
    <div className="grid gap-6">
      <CarnetStatus />
      <TeamExperiences />
    </div>
  </AdminShell>;
}
