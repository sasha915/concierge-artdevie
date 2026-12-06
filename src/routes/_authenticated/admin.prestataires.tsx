import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/art-de-vie/admin-shell";
import { TeamCatalogTabs, TeamPrestataires } from "@/components/art-de-vie/team-carnet";
import { Title } from "@/components/art-de-vie/v3";

/** Prestataires côté équipe (6 décembre) : lus dans ClickUp (Carnet › Prestataires), jamais montrés aux membres. */
export const Route = createFileRoute("/_authenticated/admin/prestataires")({
  head: () => ({ meta: [
    { title: "Prestataires — Équipe Art de Vie" },
    { name: "description", content: "Les prestataires de la conciergerie, lus dans ClickUp, réservés à l’équipe." },
  ] }),
  component: Page,
});

function Page() {
  return <AdminShell>
    <header className="mb-[22px] grid gap-5">
      <div>
        <p className="eyebrow team-mention">Carnet</p>
        <Title italic="prestataires." className="mt-3 text-primary lg:text-[clamp(52px,6vw,88px)]">Nos </Title>
        <p className="mt-2 text-[13px] text-muted-foreground">Ceux qui réalisent nos expériences et nos demandes. Liste interne, jamais montrée aux membres.</p>
      </div>
      <TeamCatalogTabs active="prestataires" />
    </header>
    <TeamPrestataires />
  </AdminShell>;
}
