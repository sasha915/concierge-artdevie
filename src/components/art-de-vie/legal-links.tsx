import { Link } from "@tanstack/react-router";
import { t } from "@/lib/i18n";

/**
 * Pages légales : mentions légales sur artdevie.co ; confidentialité, conditions et remboursement dans l'application
 * (29 décembre, /legal/…, consultables sans connexion pour l'App Store et Google Play).
 */
export function LegalLinks({ className = "" }: { className?: string }) {
  const link = "underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const dot = <span aria-hidden="true"> · </span>;
  return (
    <p className={`text-[12px] leading-5 text-muted-foreground ${className}`}>
      <a href="https://artdevie.co/mentions-legales" target="_blank" rel="noopener" className={link}>{t("Mentions légales")}</a>
      {dot}
      <Link to="/legal/$page" params={{ page: "confidentialite" }} className={link}>{t("Confidentialité")}</Link>
      {dot}
      <Link to="/legal/$page" params={{ page: "conditions" }} className={link}>{t("Conditions")}</Link>
      {dot}
      <Link to="/legal/$page" params={{ page: "remboursement" }} className={link}>{t("Remboursement")}</Link>
    </p>
  );
}
