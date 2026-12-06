import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { CreditCard, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/art-de-vie/app-shell";
import { SubHeader } from "@/components/art-de-vie/page-header";
import { EmptyState, ErrorState, Filters } from "@/components/art-de-vie/cards";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PillAction } from "@/components/art-de-vie/v3";
import { formatAmount, formatShortDate } from "@/data/art-de-vie";
import { ratePercent } from "@/lib/billing-rules";
import { invoicesQuery, planQuery, profileQuery } from "@/lib/adv-queries";
import { activateAutoDebit, billingStatus, payInvoice } from "@/lib/mollie.functions";
import { getLang, locale, t } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/membership/factures")({
  head: () => ({
    meta: [
      { title: t("Mes factures — Art de Vie") },
      { name: "description", content: t("Consultez votre formule et vos factures.") },
    ],
  }),
  component: Page,
});

function Page() {
  const [active, setActive] = useState("Toutes");
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const { data: invoices = [], isLoading, isError, refetch } = useQuery(invoicesQuery);
  const { data: profile } = useQuery(profileQuery);
  const { data: billing } = useQuery({ queryKey: ["billing-status"], queryFn: useServerFn(billingStatus) });
  const list = active === "Toutes" ? invoices : invoices.filter((i) => i.kind === active);
  const planName = billing?.plan ?? profile?.plan ?? null;
  const essentiel = planName === "Essentiel";
  // Formule Club (6 décembre) : adhésion prise en charge par le club, ni tarif ni prélèvement à montrer au membre.
  const club = planName === "Club";
  const { data: plan } = useQuery(planQuery(planName));
  // Prochain prélèvement réel (abonnement Mollie actif) ; à défaut, échéance de l'adhésion.
  const nextDate = billing?.nextPaymentDate ?? profile?.valid_until ?? null;
  const nextLabel = billing?.nextPaymentDate ? t("Prochain prélèvement") : t("Échéance de l’adhésion");

  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("paiement")) {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [queryClient]);

  async function pay(invoiceId: string) {
    setBusy(true);
    try {
      const res = await payInvoice({ data: { invoiceId } });
      if (res.ok) {
        window.location.href = res.checkoutUrl;
        return;
      }
      toast.error(t(
        res.reason === "mollie_not_configured"
          ? "Le paiement en ligne n’est pas encore activé."
          : res.reason === "payment_processing"
            ? "Votre paiement est en cours de traitement ; la facture se met à jour dès sa confirmation."
            : "Impossible de préparer ce paiement.",
      ));
      if (res.reason === "payment_processing") await queryClient.invalidateQueries({ queryKey: ["invoices"] });
    } catch {
      toast.error(t("Impossible de préparer ce paiement."));
    } finally {
      setBusy(false);
    }
  }

  async function subscribe() {
    setBusy(true);
    try {
      const res = await activateAutoDebit();
      if (res.ok) {
        window.location.href = res.checkoutUrl;
        return;
      }
      toast.error(t(
        res.reason === "mollie_not_configured"
          ? "Le prélèvement automatique n’est pas encore activé."
          : res.reason === "payment_processing"
            ? "Votre premier paiement est en cours de traitement ; le prélèvement s’activera dès sa confirmation."
            : "Impossible de préparer le prélèvement.",
      ));
    } catch {
      toast.error(t("Impossible de préparer le prélèvement."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell nav={false}>
      <div className="mx-auto max-w-3xl lg:max-w-none">
        <SubHeader title="Mes factures" />
        <section className="rounded-[28px] bg-primary-deep p-6 text-foreground sm:p-8 lg:mx-4 lg:p-10">
          <span className="eyebrow text-foreground/80">{profile?.plan ? t("Formule {name}", { name: profile.plan }) : t("Votre formule")}</span>
          {club ? (
            <p className="mt-6 font-display text-[28px] leading-tight lg:text-[48px]">{t("Adhésion prise en charge par votre club.")}</p>
          ) : <>
          <div className="mt-6 flex items-end justify-between gap-5">
            <div>
              <strong className="font-display text-[40px] lg:text-[88px] font-normal">
                {plan ? formatAmount(plan.price_cents) : "—"}
              </strong>
              <span className="text-sm">{plan ? (plan.period === "an" ? t(" / an") : t(" / mois")) : ""}</span>
            </div>
            <div className="text-right text-[10px] leading-4 opacity-80">
              {nextDate && (
                <p>
                  {nextLabel}
                  <br />
                  {new Date(`${nextDate.slice(0, 10)}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })}
                </p>
              )}
              {plan?.min_commitment_months && (
                <p className="mt-2">
                  {t("Engagement minimum")}
                  <br />
                  {t("{n} mois", { n: plan.min_commitment_months })}
                </p>
              )}
            </div>
          </div>
          {essentiel && (
            <p className="mt-4 text-[10px] leading-4 opacity-80">{t("+ 10 % de commission sur les prestations")}</p>
          )}
          {billing && !billing.hasMandate && (
            <div className="mt-5">
              {billing.interrupted && (
                <p role="status" className="mb-3 text-[12px] leading-5 opacity-90">{t("Votre prélèvement automatique est interrompu : réactivez-le pour les prochaines échéances.")}</p>
              )}
              <Button
                variant="light"
                size="lg"
                className="w-full"
                disabled={busy || !billing.configured}
                onClick={subscribe}
              >
                <RefreshCcw className="size-4" />
                {billing.configured
                  ? t("Activer le prélèvement automatique")
                  : t("Prélèvement automatique bientôt disponible")}
              </Button>
            </div>
          )}
          {billing?.hasMandate && (
            <p className="mt-5 flex items-center gap-2 text-[11px] opacity-80">
              <RefreshCcw className="size-3.5" />
              {t("Prélèvement automatique actif")}
            </p>
          )}
          </>}
        </section>
        <div className="mt-5 lg:mx-4 lg:mt-16 lg:rounded-[28px] lg:bg-primary-deep lg:p-6">
          <Filters
            values={["Toutes", "Abonnement", "Prestations"]}
            active={active}
            onChange={setActive}
            counts={{ Toutes: invoices.length, Abonnement: invoices.filter((i) => i.kind === "Abonnement").length, Prestations: invoices.filter((i) => i.kind === "Prestations").length }}
            desktop
          />
        </div>
        {isLoading ? (
          <div className="mt-5 grid gap-3">
            <Skeleton className="h-24 rounded-card bg-panel" />
            <Skeleton className="h-24 rounded-card bg-panel" />
          </div>
        ) : (
          <div className="mt-5 overflow-hidden rounded-card bg-panel px-5 lg:mx-4 lg:px-8">
            {list.map((i) => {
              // Remboursée : rien à régler ; contestée : le membre peut régler à nouveau.
              const unpaid = ["En attente", "Échouée", "Expirée", "Contestée"].includes(i.status);
              return (
                <div key={i.id} className="flex items-center gap-4 border-b border-primary/25 py-5 last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{i.number}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatShortDate(i.issued_on)} · {t(i.kind)}
                    </p>
                    {i.service_cents != null && (
                      <dl className="mt-2 grid gap-0.5 text-xs text-muted-foreground">
                        <div className="flex gap-2">
                          <dt>{t("Prestation")}</dt>
                          <dd>{formatAmount(i.service_cents)}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt>{t("Commission")}{i.commission_rate ? ` (${getLang() === "en" ? ratePercent(i.commission_rate).replace(" %", "%") : ratePercent(i.commission_rate)})` : ""}</dt>
                          <dd>{formatAmount(i.commission_cents ?? 0)}</dd>
                        </div>
                      </dl>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-display text-lg lg:text-[26px] text-primary">{formatAmount(i.amount_cents)}</p>
                    {unpaid && billing?.configured ? (
                      <PillAction size="sm" className="mt-1 h-11 pl-4" disabled={busy} onClick={() => pay(i.id)}>
                        <CreditCard className="size-3.5" />
                        {t("Payer")}
                      </PillAction>
                    ) : (
                      <span
                        className={`mt-1 inline-block rounded-full px-2.5 py-1 text-[9px] font-semibold ${i.status === "Payée" ? "bg-primary text-background" : "border border-primary/25 text-muted-foreground"}`}
                      >
                        {t(i.status)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {isError && <div className="mt-6 lg:mx-4"><ErrorState onRetry={() => void refetch()} /></div>}
        {!isLoading && !isError && list.length === 0 && (
          <div className="mt-6">
            <EmptyState>{t("Aucune facture dans cette catégorie.")}</EmptyState>
          </div>
        )}
      </div>
    </AppShell>
  );
}
