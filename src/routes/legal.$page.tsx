import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { AppShell, Logo } from "@/components/art-de-vie/app-shell";
import { frenchTypography, getLang, t } from "@/lib/i18n";
import { isLegalPage, LEGAL, LEGAL_PAGES, LEGAL_UPDATED, type LegalPage } from "@/lib/legal-content";

/**
 * Pages légales de l'application (29 décembre) : consultables sans connexion, puisque l'App Store et Google Play
 * demandent l'adresse de la politique de confidentialité. Textes dans src/lib/legal-content.ts (FR et EN).
 */
export const Route = createFileRoute("/legal/$page")({
  beforeLoad: ({ params }) => {
    if (!isLegalPage(params.page)) throw notFound();
  },
  head: ({ params }) => {
    const doc = isLegalPage(params.page) ? LEGAL[params.page][getLang()] : null;
    return { meta: [{ title: `${doc?.title ?? "Art de Vie"} — Art de Vie` }, { name: "robots", content: "noindex, nofollow" }] };
  },
  component: Page,
});

const LABELS: Record<LegalPage, string> = { confidentialite: "Confidentialité", conditions: "Conditions", remboursement: "Remboursement" };

function Page() {
  const { page } = Route.useParams();
  if (!isLegalPage(page)) return null;
  const lang = getLang();
  const doc = LEGAL[page][lang];
  // Espaces fines insécables du français (« ; », « : », guillemets), comme pour le reste de l'application.
  const typo = (text: string) => (lang === "fr" ? frenchTypography(text) : text);
  const updated = new Date(`${LEGAL_UPDATED}T12:00:00`).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
  return (
    <AppShell nav={false}>
      <article className="mx-auto max-w-[720px] px-2 pb-16 pt-10 text-foreground lg:pt-16">
        <Link to="/" className="inline-block"><Logo inverse className="h-[22px] w-auto" /></Link>
        <nav aria-label={t("Pages légales")} className="mt-8 flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
          {LEGAL_PAGES.map((p) => (
            <Link key={p} to="/legal/$page" params={{ page: p }} aria-current={p === page ? "page" : undefined} className={p === page ? "text-foreground underline underline-offset-4" : "hover:text-foreground"}>
              {t(LABELS[p])}
            </Link>
          ))}
        </nav>
        <h1 className="mt-8 font-display text-[38px] leading-[1.04] tracking-[-0.02em] lg:text-[56px]">{typo(doc.title)}</h1>
        <p className="mt-3 text-[13px] text-muted-foreground">{t("Mise à jour le {date}", { date: updated })}</p>
        <p className="mt-6 text-[15px] leading-7 text-muted-foreground lg:text-[17px]">{typo(doc.intro)}</p>
        {doc.sections.map((s) => (
          <section key={s.title} className="mt-9">
            <h2 className="text-[20px] leading-tight tracking-[-0.02em] lg:text-[24px]">{typo(s.title)}</h2>
            {s.paragraphs.map((p, i) => <p key={i} className="mt-3 text-[15px] leading-7 text-muted-foreground lg:text-[16px]">{typo(p)}</p>)}
          </section>
        ))}
      </article>
    </AppShell>
  );
}
