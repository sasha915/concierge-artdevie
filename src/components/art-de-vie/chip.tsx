import { cn } from "@/lib/utils";

/**
 * Pastille de choix (6 décembre) : un seul rendu pour toute l'app, membre comme équipe,
 * celui des filtres de « Nos adresses ». Active : fond clair ; inactive : texte seul, fond au survol.
 */
export function chipClass(on: boolean, extra?: string): string {
  return cn(
    "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
    on ? "bg-primary text-primary-foreground" : "text-foreground/85 hover:bg-foreground/10",
    extra,
  );
}

/** Nombre affiché dans une pastille. */
export function ChipCount({ on, value }: { on: boolean; value: number }) {
  return (
    <span className={cn("min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5", on ? "bg-primary-foreground/20" : "bg-foreground/10 text-foreground/70")}>
      {value}
    </span>
  );
}

/** Sélecteur segmenté (6 décembre) : conteneur commun aux onglets Adresses / Offres et aux bascules de l'équipe. */
export const segmentGroupClass = "inline-flex gap-1 rounded-full border border-foreground/20 bg-foreground/6 p-1";

/** Segment d'un sélecteur : l'actif en clair, les autres en texte. */
export function segmentClass(on: boolean, extra?: string): string {
  return cn(
    "inline-flex h-10 items-center justify-center rounded-full px-4 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
    on ? "bg-foreground text-primary-deep shadow-sm disabled:opacity-100" : "text-foreground/80 hover:text-foreground",
    extra,
  );
}
