import { Check } from "lucide-react";
import { chipClass } from "./chip";
import { t } from "@/lib/i18n";

/** Clé de session posée par « Plus tard » : le questionnaire ne se représente qu'à la connexion suivante. */
export const WELCOME_LATER_KEY = "adv-welcome-later";

/** Choix multiples en pilules ; chaque option est un bouton à bascule accessible au clavier. */
export function ChoiceGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  function toggle(option: string) {
    onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]);
  }
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(option)}
            className={chipClass(on)}
          >
            {on && <Check className="size-4" aria-hidden />}
            {t(option)}
          </button>
        );
      })}
    </div>
  );
}
