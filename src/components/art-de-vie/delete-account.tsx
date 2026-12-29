import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteMyAccount } from "@/lib/account.functions";
import { deleteMyDelegateAccess } from "@/lib/delegates.functions";
import { ERASURE_DAYS } from "@/lib/account-rules";
import { t } from "@/lib/i18n";

/**
 * « Supprimer mon compte » (29 décembre) : exigé par Apple et Google pour publier l'application.
 * Confirmation en place, comme l'annulation d'une demande ; une fois le compte fermé, le membre est déconnecté.
 */
export function DeleteAccount({ onDeleted, kind = "membre" }: { onDeleted: () => Promise<void>; kind?: "membre" | "proche" }) {
  const removeMember = useServerFn(deleteMyAccount);
  const removeDelegate = useServerFn(deleteMyDelegateAccess);
  const remove = kind === "proche" ? removeDelegate : removeMember;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      const res = await remove();
      if (!res.ok) { toast.error(t(res.reason)); return; }
      toast.success(t("Votre compte est fermé."));
      await onDeleted();
    } catch {
      toast.error(t("Votre compte n’a pas pu être fermé. Réessayez dans un instant ou écrivez-nous."));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start px-2 text-[13px] text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {t("Supprimer mon compte")}
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-labelledby="delete-account-title" aria-describedby="delete-account-text" className="rounded-[22px] bg-panel p-5 text-foreground lg:basis-full">
      <p id="delete-account-title" className="text-[17px] leading-tight tracking-[-0.02em]">{t("Supprimer votre compte ?")}</p>
      <p id="delete-account-text" className="mt-2 text-[14px] leading-6 text-muted-foreground">
        {kind === "proche"
          ? t("Votre accès est retiré immédiatement et vous êtes déconnecté ; votre adresse est effacée. Les demandes faites pour le membre restent dans son espace, à son nom. Cette décision est définitive.")
          : t("Votre compte est fermé immédiatement et vous êtes déconnecté ; le prélèvement de votre adhésion est arrêté. Vos informations, vos demandes et vos échanges sont effacés sous {days} jours. Seules vos factures sont conservées, comme la loi nous y oblige. Cette décision est définitive.", { days: String(ERASURE_DAYS) })}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => void confirm()}>{busy ? t("Fermeture en cours…") : t("Supprimer mon compte")}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setOpen(false)}>{t("Conserver mon compte")}</Button>
      </div>
    </div>
  );
}
