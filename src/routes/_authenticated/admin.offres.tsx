import { createFileRoute, redirect } from "@tanstack/react-router";
import { currentCategory } from "@/lib/request-categories";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AdminShell, TeamLoadError } from "@/components/art-de-vie/admin-shell";
import { CarnetStatus, TeamCatalogTabs } from "@/components/art-de-vie/team-carnet";
import { Title } from "@/components/art-de-vie/v3";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { imageFor } from "@/data/art-de-vie";
import { CLICKUP_OFFRES_URL, adminOffersQuery, clickupTaskUrl, teamAddressesQuery, teamExperiencesQuery } from "@/lib/admin-queries";
import { setOfferPublished, type AdminOffer } from "@/lib/admin.functions";

/**
 * Offres privées (6 décembre, décision de Sasha) : tenues dans ClickUp, Conciergerie › Carnet › Offres, et copiées
 * avec le carnet. Cette page ne fait que les montrer ; on les crée, modifie et termine dans ClickUp.
 */
export const Route = createFileRoute("/_authenticated/admin/offres")({
  beforeLoad: ({ context }) => { if (context.teamRole !== "admin") throw redirect({ to: "/admin/adresses" }); },
  head: () => ({ meta: [
    { title: "Offres — Équipe Art de Vie" },
    { name: "description", content: "Les offres du moment telles que les membres les voient, tenues dans ClickUp." },
  ] }),
  component: Page,
});

/** Date de fin lisible (« jusqu'au 31 décembre 2026 inclus »). */
function endLabel(d: string | null | undefined): string | null {
  return d ? `jusqu’au ${new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} inclus` : null;
}

function Page() {
  const qc = useQueryClient();
  const { data: offers = [], isLoading, isError, refetch } = useQuery(adminOffersQuery);
  const { data: addresses = [] } = useQuery(teamAddressesQuery);
  const { data: experiences = [] } = useQuery(teamExperiencesQuery);
  const linkName = (o: AdminOffer) => o.address_id ? addresses.find((a) => a.id === o.address_id)?.name : o.experience_id ? experiences.find((e) => e.id === o.experience_id)?.name : null;
  const publish = useServerFn(setOfferPublished);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const today = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });

  async function toggle(o: AdminOffer) {
    if (o.published && !window.confirm(`Retirer l’offre « ${o.title} » ? Elle ne sera plus visible des membres.`)) return;
    setBusy(o.id); setNotice(null);
    try {
      const r = await publish({ data: { id: o.id, published: !o.published } });
      setNotice(r.ok ? { ok: true, text: o.published ? "Offre retirée." : "Offre republiée." } : { ok: false, text: r.reason });
      await qc.invalidateQueries({ queryKey: ["admin", "offers"] });
      await qc.invalidateQueries({ queryKey: ["offers"] });
    } catch { setNotice({ ok: false, text: "L’opération a échoué." }); }
    finally { setBusy(null); }
  }

  return <AdminShell>
    <header className="mb-[22px] grid gap-5">
      <div>
        <p className="eyebrow team-mention">Carnet</p>
        <Title italic="offres." className="mt-3 text-primary lg:text-[clamp(52px,6vw,88px)]">Les </Title>
        <p className="mt-2 max-w-[62ch] text-[13px] leading-5 text-muted-foreground">
          Tenues dans ClickUp (<a href={CLICKUP_OFFRES_URL} target="_blank" rel="noopener noreferrer" className="underline">Conciergerie › Carnet › Offres</a>) : une offre « publiée », avec un avantage et une catégorie, apparaît aux membres à la copie suivante ; « terminée » ou passée sa date de fin, elle disparaît. Rattachée à une expérience, son partenaire n’est jamais copié.
        </p>
      </div>
      <TeamCatalogTabs active="offres" />
      <CarnetStatus />
    </header>

    {notice && <p role="status" className={`mb-5 rounded-2xl p-4 text-xs leading-5 text-primary ${notice.ok ? "bg-primary/10" : "border border-primary/25"}`}>{notice.text}</p>}

    {isLoading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Skeleton className="h-72 rounded-[24px] bg-primary/10" /><Skeleton className="h-72 rounded-[24px] bg-primary/10" /></div>
      : isError ? <TeamLoadError onRetry={() => void refetch()} />
      : offers.length === 0 ? <p className="team-panel rounded-[28px] p-6 text-[14px] text-muted-foreground">Aucune offre pour le moment. Créez-la dans ClickUp, liste Offres, au statut « publiée ».</p>
      : <ul className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {offers.map((o) => {
          const src = o.preview_url ?? imageFor(o.image_key);
          const ended = !!o.ends_on && o.ends_on < today;
          const visible = o.published && !ended;
          return <li key={o.id} className={`team-panel flex min-w-0 flex-col overflow-hidden rounded-[24px] ${visible ? "" : "opacity-70"}`}>
            <div className="relative h-44 bg-primary-deep">{src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center font-display text-2xl italic text-primary-foreground">{currentCategory(o.category)}</span>}
              <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-medium ${visible ? "bg-primary text-primary-foreground" : "border border-dashed border-foreground/40 bg-background/80 text-foreground"}`}>{!o.published ? "Retirée" : ended ? "Échue" : "Visible des membres"}</span></div>
            <div className="flex flex-1 flex-col p-5">
              <p className="eyebrow team-mention">{o.promo}</p>
              <h2 className="mt-2 text-[20px] text-primary">{o.title}</h2>
              <p className="mt-1 text-[13px] text-muted-foreground">{o.experience_id ? "Partenaire non montré" : o.partner}{o.place ? ` · ${o.place}` : ""}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">{currentCategory(o.category)} · {o.validity}</p>
              {(o.address_id || o.experience_id) && <p className="mt-1 text-[13px] text-muted-foreground">{o.address_id ? "Adresse" : "Expérience"} : {linkName(o) ?? "fiche absente de l’application"}</p>}
              {o.ends_on && !ended && <p className="mt-1 text-[13px] text-muted-foreground">Visible {endLabel(o.ends_on)}</p>}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                {o.clickup_task_id
                  ? <a href={clickupTaskUrl(o.clickup_task_id)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-full border border-border px-4 text-[13px] font-medium hover:bg-primary/10">Modifier dans ClickUp</a>
                  : <>
                    <span className="self-center text-[12px] text-muted-foreground">Ancienne offre créée dans l’application</span>
                    <Button type="button" variant="outline" size="sm" disabled={busy === o.id} onClick={() => toggle(o)}>{o.published ? "Retirer" : "Republier"}</Button>
                  </>}
              </div>
            </div>
          </li>;
        })}
      </ul>}
  </AdminShell>;
}
