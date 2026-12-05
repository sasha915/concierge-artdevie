import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { getTimeZone, guestsIssue, scheduleIssue, todayIn } from "@/lib/timezone";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { AppShell, Logo, TopBar } from "@/components/art-de-vie/app-shell";
import { Photo } from "@/components/art-de-vie/cards";
import { PillAction, StatusTimeline, Title } from "@/components/art-de-vie/v3";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { carnetClient } from "@/lib/carnet-client";
import { addressesQuery, requestsQuery } from "@/lib/adv-queries";
import { formatTime } from "@/data/art-de-vie";
import { RHYTHMS, rhythmLabel, type Rhythm } from "@/lib/planning-rules";
import { createRecurringFromRequest } from "@/lib/messages.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import bassin from "@/assets/v3/bassin.jpg.asset.json";
import entree from "@/assets/v3/entree-de-nuit.jpg.asset.json";
import vendome from "@/assets/v3/place-vendome.jpg.asset.json";
import village from "@/assets/v3/village-cotier.jpg.asset.json";
import { locale, t, tPair } from "@/lib/i18n";
import { useDelegation } from "@/components/art-de-vie/use-delegation";
import { LabeledField } from "@/components/art-de-vie/field";
import { createDelegateRequest } from "@/lib/delegates.functions";
import { CATEGORY_NOTES, guestsLabelFor, type RequestCategory } from "@/lib/request-categories";

const cats = [
  { name: "Tables", note: CATEGORY_NOTES["Tables"], image: entree.url, imageKey: "entree-de-nuit" },
  { name: "Séjours", note: CATEGORY_NOTES["Séjours"], image: village.url, imageKey: "village-cotier" },
  { name: "Transferts", note: CATEGORY_NOTES["Transferts"], image: vendome.url, imageKey: "place-vendome" },
  { name: "Bien-être", note: CATEGORY_NOTES["Bien-être"], image: bassin.url, imageKey: "bassin" },
] as const;

/** Catégories sans photo (5 décembre) : présentées en tuiles typographiques. */
const moreCats = [
  { name: "Nuits", note: CATEGORY_NOTES["Nuits"], imageKey: "nuits" },
  { name: "Événements", note: CATEGORY_NOTES["Événements"], imageKey: "evenements" },
  { name: "Shopping", note: CATEGORY_NOTES["Shopping"], imageKey: "shopping" },
] as const;

const surMesure = { name: "Sur mesure", note: CATEGORY_NOTES["Sur mesure"], imageKey: "sur-mesure" } as const;
const allCats = [...cats, ...moreCats, surMesure];

/** Date du jour dans la ville du membre, pour interdire une date passée. */
function todayIso(): string {
  return todayIn();
}

/** Raisons de refus renvoyées par la base (contrôles serveur), en clair. */
function rejectionMessage(message: string | undefined): string {
  if (/date_passee/.test(message ?? "")) return t("La date souhaitée est déjà passée.");
  if (/heure_passee/.test(message ?? "")) return t("L’heure souhaitée est déjà passée.");
  if (/couverts_invalides/.test(message ?? "")) return t("Indiquez un nombre de personnes entre 1 et 500.");
  return t("L’envoi a échoué. Réessayez dans un instant.");
}

export const Route = createFileRoute("/_authenticated/demandes/nouvelle")({
  validateSearch: (search: Record<string, unknown>): { offer?: string | undefined; renew?: string | undefined; category?: string | undefined; partner?: string | undefined; address?: string | undefined } => ({
    offer: typeof search["offer"] === "string" ? search["offer"] : undefined,
    renew: typeof search["renew"] === "string" ? search["renew"] : undefined,
    category: typeof search["category"] === "string" && allCats.some((c) => c.name === search["category"]) ? search["category"] : undefined,
    partner: typeof search["partner"] === "string" ? search["partner"].slice(0, 200) : undefined,
    // Carnet d'adresses (5 décembre) : demande faite depuis une adresse recommandée.
    address: typeof search["address"] === "string" && /^[0-9a-f-]{36}$/i.test(search["address"]) ? search["address"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: t("Nouvelle demande — Art de Vie") },
      { name: "description", content: t("Confiez une nouvelle demande à votre conciergerie.") },
    ],
  }),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const createRecurring = useServerFn(createRecurringFromRequest);
  // Lot 5.4 : un proche autorisé envoie sa demande par le serveur, sans récurrence.
  const { delegation } = useDelegation();
  const createAsDelegate = useServerFn(createDelegateRequest);
  const { offer, renew, category: offerCategory, partner, address } = Route.useSearch();
  const queryClient = useQueryClient();
  const { data: previous = [] } = useQuery(requestsQuery);
  const { data: addresses = [] } = useQuery({ ...addressesQuery, enabled: !!address && !delegation });
  const place = address ? addresses.find((a) => a.id === address) ?? null : null;
  // Depuis une offre ou une adresse : catégorie déjà choisie, on commence aux précisions.
  const [step, setStep] = useState<1 | 2 | 3>((offer || address) && offerCategory ? 2 : 1);
  const [category, setCategory] = useState(offerCategory ?? "Tables");
  const [title, setTitle] = useState(offer ?? "");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [guests, setGuests] = useState("");
  const [description, setDescription] = useState(offer && partner ? t("Offre : {partner}", { partner }) : "");
  const [busy, setBusy] = useState(false);
  // Un seul envoi à la fois ; l'identifiant fixé d'avance rend un second envoi sans effet (doublon refusé par la base).
  const sending = useRef(false);
  const draftId = useRef<string>(crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [rhythm, setRhythm] = useState<"aucune" | Rhythm>("aucune");
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [nextDate, setNextDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [stepError, setStepError] = useState<string | null>(null);

  // Accessibilité : à chaque changement d'étape, le focus passe en haut de la nouvelle étape (lecteurs d'écran, clavier).
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return; }
    window.scrollTo({ top: 0 });
    const target = document.querySelector<HTMLElement>("main h1, main h2, h1, h2");
    if (target) { target.setAttribute("tabindex", "-1"); target.focus({ preventScroll: true }); }
  }, [step]);

  // Depuis une adresse : son nom devient l'intitulé de la demande.
  useEffect(() => {
    if (place) setTitle((current: string) => current || place.name);
  }, [place]);

  // « Renouveler cette demande » : catégorie, prestation, couverts et précisions repris, date laissée vide.
  const [renewed, setRenewed] = useState(false);
  useEffect(() => {
    if (!renew || renewed) return;
    const source = previous.find((r) => r.id === renew);
    if (!source) return;
    setCategory(source.category);
    setTitle(source.title);
    setGuests(source.guests ? String(source.guests) : "");
    setDescription(source.description ?? "");
    setStep(2);
    setRenewed(true);
  }, [renew, renewed, previous]);

  async function submit() {
    if (sending.current || createdId) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    if (delegation) {
      try {
        const res = await createAsDelegate({ data: {
          category: category as RequestCategory,
          title: title || `${t("Demande")} ${t(category).toLowerCase()}`,
          description,
          scheduledDate: date,
          scheduledTime: time,
          guests: guests ? Number(guests) : null,
          draftId: draftId.current,
        } });
        if (!res.ok) { sending.current = false; setError(t(res.reason)); return; }
        await queryClient.invalidateQueries({ queryKey: ["delegate-requests"] });
        setCreatedId(res.id);
      } catch {
        sending.current = false;
        setError(t("L’envoi a échoué. Réessayez dans un instant."));
      } finally {
        setBusy(false);
      }
      return;
    }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      sending.current = false;
      setBusy(false);
      setError(t("Votre session a expiré. Reconnectez-vous."));
      return;
    }
    const { error: insertError } = await carnetClient(supabase)
      .from("requests")
      .insert({
        id: draftId.current,
        user_id: auth.user.id,
        category,
        title: title || `${t("Demande")} ${t(category).toLowerCase()}`,
        description,
        scheduled_date: date || null,
        scheduled_time: time || null,
        guests: guests ? Number(guests) : null,
        image_key: allCats.find((cat) => cat.name === category)?.imageKey ?? "entree-de-nuit",
        // Colonne posée par la migration 0040 : envoyée seulement pour une demande faite depuis une adresse.
        ...(place ? { address_id: place.id } : {}),
      });
    // 23505 : la demande existe déjà (premier envoi parvenu malgré une erreur réseau) ; on la considère transmise.
    if (insertError && insertError.code !== "23505") {
      sending.current = false;
      setBusy(false);
      setError(rejectionMessage(insertError.message));
      return;
    }
    const data = { id: draftId.current };
    if (rhythm !== "aucune") {
      try {
        const rec = await createRecurring({ data: { requestId: data.id, recurrence: { rhythm, dates: extraDates, endDate: endDate || null } } });
        if (!rec.ok) toast.error(t("Votre demande est transmise, mais pas sa récurrence : {reason}", { reason: t(rec.reason) }));
      } catch {
        toast.error(t("Votre demande est transmise, mais sa récurrence n’a pas pu être enregistrée."));
      }
      await queryClient.invalidateQueries({ queryKey: ["recurring"] });
    }
    await queryClient.invalidateQueries({ queryKey: ["requests"] });
    setBusy(false);
    setCreatedId(data.id);
  }

  if (createdId)
    return (
      <AppShell nav={false}>
        <div className="mx-auto max-w-[720px] lg:max-w-none">
          <div className="lg:hidden">
            <WizardHeader step={3} complete />
          </div>
          <DesktopWizardHeader step={3} complete />
          <section className="px-1 pt-16 text-primary lg:mx-[clamp(20px,3.9vw,56px)] lg:grid lg:grid-cols-12 lg:gap-x-12">
            <span className="flex size-20 items-center justify-center rounded-full lg:col-start-8 lg:row-start-1 bg-primary text-background">
              <Check className="size-8" />
            </span>
            <Title italic={tPair("Demande", "transmise.")[1]} className="mt-8 text-[46px] lg:hidden">
              {tPair("Demande", "transmise.")[0]}
              <br />
            </Title>
            <p className="mt-5 max-w-md text-[14px] leading-6 text-muted-foreground lg:col-span-5 lg:col-start-8 lg:row-start-2 lg:text-[18px] lg:leading-7">
              {t("Vous pouvez suivre son avancement à tout moment depuis Mes demandes.")}
            </p>
            <div className="mt-7 rounded-[28px] bg-panel p-5 lg:col-span-7 lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:mt-0 lg:p-8">
              <div className="flex items-center justify-between">
                <span className="eyebrow text-primary">{t(category)}</span>
                <span className="rounded-full bg-panel px-3 py-1 text-[11px] font-medium">{t("Nouvelle")}</span>
              </div>
              <h2 className="v3-card-title mt-6 text-[23px] lg:text-[40px]">{title}</h2>
              <div className="mt-5">
                <StatusTimeline status="Nouvelle" />
              </div>
            </div>
            <PillAction asChild className="mt-7 w-full lg:col-span-5 lg:col-start-8 lg:row-start-3 lg:w-fit">
              <Link to="/demandes">{t("Voir mes demandes")}</Link>
            </PillAction>
            <Button
              variant="link"
              className="mt-2 px-0 lg:col-span-5 lg:col-start-8 lg:row-start-4 lg:justify-start"
              onClick={() => navigate({ to: "/" })}
            >
              {t("Retour à l’accueil")}
            </Button>
          </section>
        </div>
      </AppShell>
    );

  return (
    <AppShell nav={false}>
      <div className="mx-auto max-w-[760px] lg:max-w-none">
        <div className="lg:hidden">
          <WizardHeader step={step} />
        </div>
        <DesktopWizardHeader step={step} />
        {step === 1 && (
          <section className="pt-8 lg:mx-[clamp(20px,3.9vw,56px)] lg:pt-16">
            <p className="eyebrow text-primary lg:hidden">{t("Catégorie")}</p>
            <Title italic={tPair("Que pouvons-nous", "organiser ?")[1]} className="mt-4 text-[38px] text-primary lg:hidden">
              {tPair("Que pouvons-nous", "organiser ?")[0]}
              <br />
            </Title>
            <div className="mt-6 grid grid-cols-2 gap-3 md:gap-4 lg:mt-0 lg:grid-cols-4">
              {cats.map((cat) => (
                <Button
                  key={cat.name}
                  type="button"
                  variant="ghost"
                  onClick={() => setCategory(cat.name)}
                  aria-pressed={category === cat.name}
                  className={cn(
                    "relative h-[188px] md:h-[260px] lg:h-[400px] overflow-hidden rounded-[18px] border-2 p-0 text-left text-foreground transition-transform active:scale-[0.98]",
                    category === cat.name ? "border-primary" : "border-transparent",
                  )}
                >
                  <Photo src={cat.image} alt={t(cat.name)} className="absolute inset-0 h-full w-full" />
                  <span className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full border border-foreground/60 bg-foreground/10">
                    {category === cat.name && <Check className="size-4" />}
                  </span>
                  <span className="absolute inset-x-4 bottom-4 whitespace-normal">
                    <strong className="block text-[20px] font-normal md:text-[30px] lg:text-[40px]">{t(cat.name)}</strong>
                    <small className="mt-1 block text-[11px] leading-4">{t(cat.note)}</small>
                  </span>
                </Button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3 md:mt-4 md:gap-4">
              {moreCats.map((cat) => (
                <Button
                  key={cat.name}
                  type="button"
                  variant="ghost"
                  onClick={() => setCategory(cat.name)}
                  aria-pressed={category === cat.name}
                  className={cn(
                    "relative h-[112px] overflow-hidden rounded-[18px] border-2 bg-panel p-0 text-left text-foreground transition-transform active:scale-[0.98] md:h-[140px] lg:h-[160px]",
                    category === cat.name ? "border-primary" : "border-transparent",
                  )}
                >
                  <span className="absolute right-2.5 top-2.5 flex size-7 items-center justify-center rounded-full border border-foreground/60 bg-foreground/10">
                    {category === cat.name && <Check className="size-4" />}
                  </span>
                  <span className="absolute inset-x-3 bottom-3 whitespace-normal md:inset-x-4 md:bottom-4">
                    <strong className="block text-[17px] font-normal md:text-[24px] lg:text-[28px]">{t(cat.name)}</strong>
                    <small className="mt-1 hidden text-[11px] leading-4 md:block">{t(cat.note)}</small>
                  </span>
                </Button>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCategory(surMesure.name)}
              aria-pressed={category === surMesure.name}
              className={cn(
                "relative mt-3 h-[120px] w-full overflow-hidden rounded-[18px] border-2 bg-primary-deep p-0 text-left text-foreground transition-transform active:scale-[0.98] md:mt-4 md:h-[150px] lg:h-[180px]",
                category === surMesure.name ? "border-primary" : "border-transparent",
              )}
            >
              <Logo
                inverse
                className="pointer-events-none absolute -right-6 -bottom-10 h-[180px] w-auto opacity-[0.06] lg:h-[260px]"
              />
              <span className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full border border-foreground/60 bg-foreground/10">
                {category === surMesure.name && <Check className="size-4" />}
              </span>
              <span className="absolute inset-x-5 bottom-4 whitespace-normal">
                <strong className="block text-[20px] font-normal md:text-[30px] lg:text-[32px]">
                  {tPair("Sur", "mesure")[0]}{" "}<span className="font-display italic">{tPair("Sur", "mesure")[1]}</span>
                </strong>
                <small className="mt-1 block text-[11px] leading-4">{t(surMesure.note)}</small>
              </span>
            </Button>
            <PillAction className="mt-6 w-full lg:ml-auto lg:flex lg:w-[220px]" onClick={() => setStep(2)}>
              {t("Continuer")}
            </PillAction>
          </section>
        )}
        {step === 2 && (
          <section className="pt-8 lg:mx-[clamp(20px,3.9vw,56px)] lg:grid lg:grid-cols-12 lg:gap-6 lg:pt-16">
            <aside className="hidden lg:col-span-4 lg:flex lg:flex-col lg:rounded-[28px] lg:bg-primary-deep lg:p-8 lg:text-foreground">
              <p className="lg:eyebrow lg:text-foreground/80">{t("Catégorie")}</p>
              <h2 className="lg:v3-card-title lg:mt-auto lg:pt-24 lg:text-[64px]">{t(category)}</h2>
              <p className="lg:mt-5 lg:text-[16px] lg:leading-7">
                {t("Indiquez l’essentiel ; votre conciergerie reviendra vers vous pour le reste.")}
              </p>
            </aside>
            <p className="eyebrow text-primary lg:hidden">{t("Détails")} · {t(category)}</p>
            <Title italic={tPair("Votre", "demande.")[1]} className="mt-4 text-[38px] text-primary lg:hidden">
              {tPair("Votre", "demande.")[0]}{" "}
            </Title>
            <form
              className="mt-6 rounded-card bg-card p-4 sm:p-7 lg:col-span-8 lg:mt-0 lg:p-8"
              onSubmit={(e) => {
                e.preventDefault();
                if (date && date < todayIso()) { setStepError(t("La date souhaitée est déjà passée.")); return; }
                if (scheduleIssue(date, time, getTimeZone()) === "heure_passee") { setStepError(t("L’heure souhaitée est déjà passée.")); return; }
                if (guestsIssue(guests ? Number(guests) : null)) { setStepError(t("Indiquez un nombre de personnes entre 1 et 500.")); return; }
                if (rhythm !== "aucune" && !date) { setStepError(t("Indiquez la date de la première échéance.")); return; }
                if (rhythm === "dates" && extraDates.length === 0) { setStepError(t("Ajoutez au moins une autre date.")); return; }
                setStepError(null);
                setStep(3);
              }}
            >
              <div className="grid gap-5 lg:grid-cols-3">
                <Field label={t("Prestation souhaitée")} desktopFull>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    placeholder={t("Ex. Une table avec vue")}
                  />
                </Field>
                <Field label={t("Date souhaitée")}>
                  <Input type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <div className="grid grid-cols-2 gap-3 lg:col-span-2">
                  <Field label={t("Heure")}>
                    <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                  </Field>
                  <Field label={t(guestsLabelFor(category))}>
                    <Input
                      type="number"
                      min="1"
                      value={guests}
                      onChange={(e) => setGuests(e.target.value)}
                      placeholder="2"
                    />
                  </Field>
                </div>
                <Field label={t("Précisions pour votre conciergerie")} desktopFull>
                  <Textarea
                    rows={5}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t("Vos envies, contraintes ou attentions particulières…")}
                  />
                </Field>
                {!delegation && <Field label={t("Récurrence")} desktopFull>
                  <select
                    value={rhythm}
                    onChange={(e) => setRhythm(e.target.value as "aucune" | Rhythm)}
                    className="v3-field flex w-full py-1 text-base focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
                  >
                    {RHYTHMS.map((r) => (
                      <option key={r.value} value={r.value}>{t(r.label)}</option>
                    ))}
                  </select>
                  {rhythm !== "aucune" && (
                    <div className="mt-3 grid gap-3 rounded-[16px] bg-panel p-4 text-primary">
                      {rhythm === "dates" && (
                        <div>
                          <p className="text-[12px] text-muted-foreground">{t("Autres dates (la première est la date souhaitée)")}</p>
                          <div className="mt-2 flex gap-2">
                            <Input type="date" min={date || todayIso()} value={nextDate} onChange={(e) => setNextDate(e.target.value)} aria-label={t("Ajouter une date")} />
                            <Button type="button" variant="soft" onClick={() => { if (nextDate && !extraDates.includes(nextDate)) setExtraDates([...extraDates, nextDate].sort()); setNextDate(""); }}>{t("Ajouter")}</Button>
                          </div>
                          {extraDates.length > 0 && (
                            <ul className="mt-2 flex flex-wrap gap-2">
                              {extraDates.map((d) => (
                                <li key={d}>
                                  <button type="button" onClick={() => setExtraDates(extraDates.filter((x) => x !== d))} className="inline-flex h-9 items-center gap-1 rounded-full bg-card px-3 text-[12px]" aria-label={t("Retirer le {date}", { date: d })}>
                                    {new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" })} <X className="size-3" />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                      <div>
                        <p className="text-[12px] text-muted-foreground">{t("Date de fin (facultative)")}</p>
                        <Input type="date" min={date || todayIso()} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-2" aria-label={t("Date de fin de la récurrence")} />
                      </div>
                      <p className="text-[12px] leading-5 text-muted-foreground">{t("Chaque échéance crée une demande sept jours avant sa date, que vous suivez comme les autres.")}</p>
                    </div>
                  )}
                </Field>}
              </div>
              {stepError && <p role="alert" className="mt-4 rounded-[18px] bg-panel p-4 text-xs leading-5 text-primary">{stepError}</p>}
              <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-2 lg:flex lg:justify-between">
                <Button type="button" variant="outline" size="lg" onClick={() => setStep(1)}>
                  {t("Retour")}
                </Button>
                <PillAction type="submit" className="w-full lg:w-[220px]">
                  {t("Continuer")}
                </PillAction>
              </div>
            </form>
          </section>
        )}
        {step === 3 && (
          <section className="pt-8 lg:mx-[clamp(20px,3.9vw,56px)] lg:grid lg:grid-cols-12 lg:gap-x-10 lg:pt-16">
            <p className="eyebrow text-primary lg:hidden">{t("Récapitulatif")}</p>
            <Title italic={tPair("Tout est", "exact ?")[1]} className="mt-4 text-[38px] text-primary lg:hidden">
              {tPair("Tout est", "exact ?")[0]}{" "}
            </Title>
            <div className="mt-6 rounded-[28px] bg-primary-deep p-5 text-foreground lg:col-span-7 lg:row-span-3 lg:mt-0 lg:p-8">
              <p className="eyebrow text-foreground">{t(category)}</p>
              <h2 className="v3-card-title mt-5 text-[29px] lg:text-[52px]">{title}</h2>
              <dl className="mt-5 divide-y divide-foreground/22 border-t border-foreground/22 text-[13px]">
                <Review
                  label={t("Date")}
                  value={date ? new Date(`${date}T12:00:00`).toLocaleDateString(locale()) : t("À définir")}
                />
                <Review label={t("Heure")} value={time ? formatTime(time) : t("À définir")} />
                <Review label={t(guestsLabelFor(category))} value={guests || t("À définir")} />
                {place && <Review label={t("Adresse")} value={place.name} />}
                <Review label={t("Précisions")} value={description || t("Aucune")} />
                {rhythm !== "aucune" && <Review label={t("Récurrence")} value={t(rhythmLabel(rhythm))} />}
              </dl>
            </div>
            <p className="mt-5 text-[13px] leading-5 text-muted-foreground lg:col-span-5 lg:mt-0 lg:self-end lg:border-t lg:border-primary/25 lg:pt-6 lg:text-[18px] lg:leading-7">
              {t("Votre demande nous sera transmise dès l’envoi.")}
            </p>
            {error && (
              <p role="alert" className="mt-4 rounded-[18px] lg:col-span-5 bg-panel p-4 text-xs leading-5 text-primary">
                {error}
              </p>
            )}
            <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-2 lg:col-span-5 lg:flex lg:items-start lg:justify-between">
              <Button type="button" variant="outline" size="lg" onClick={() => setStep(2)}>
                {t("Modifier")}
              </Button>
              <PillAction onClick={() => void submit()} disabled={busy} className="w-full lg:w-[220px]">
                {busy ? t("Envoi…") : t("Envoyer")}
              </PillAction>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

function WizardHeader({ step, complete = false }: { step: 1 | 2 | 3; complete?: boolean }) {
  return (
    <header className="sticky top-0 z-40 -mx-5 bg-background px-5 pb-3 pt-3 sm:-mx-8 sm:px-8 lg:static lg:mx-0 lg:px-0 lg:pt-0">
      <div className="grid h-[52px] grid-cols-[44px_minmax(0,1fr)_44px] items-center rounded-full bg-primary-deep px-1 text-foreground">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="border border-foreground/22 text-foreground hover:bg-foreground/10"
        >
          <Link to="/demandes" aria-label={t("Fermer")}>
            <X />
          </Link>
        </Button>
        <Logo inverse className="mx-auto h-[20px] w-auto" />
        {!complete && <span className="text-center text-[10px] font-semibold tracking-[0.13em]">{step} / 3</span>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[1, 2, 3].map((part) => (
          <span key={part} className={cn("h-[3px] rounded-full", part <= step ? "bg-primary" : "bg-primary/15")} />
        ))}
      </div>
    </header>
  );
}

function Field({
  label,
  children,
  desktopFull = false,
}: {
  label: string;
  children: React.ReactNode;
  desktopFull?: boolean;
}) {
  return <LabeledField label={label} className={desktopFull ? "lg:col-span-3" : undefined}>{children}</LabeledField>;
}

function Review({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[100px_minmax(0,1fr)] gap-3 py-4">
      <dt className="text-foreground/70">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}

function DesktopWizardHeader({ step, complete = false }: { step: 1 | 2 | 3; complete?: boolean }) {
  const pair = complete
    ? tPair("Demande", "transmise.")
    : step === 1
      ? tPair("Que pouvons-nous", "organiser ?")
      : step === 2
        ? tPair("Votre", "demande.")
        : tPair("Tout est", "exact ?");
  const heading = [`${pair[0]} `, pair[1]] as const;
  return (
    <section className="hidden lg:relative lg:flex lg:min-h-[440px] lg:flex-col lg:overflow-hidden lg:rounded-[28px] lg:bg-primary-deep lg:px-[clamp(20px,3.9vw,56px)] lg:py-6 lg:text-foreground">
      <Logo inverse className="lg:pointer-events-none lg:absolute lg:bottom-10 lg:left-1/3 lg:w-full lg:opacity-5" />
      <div className="lg:relative">
        <TopBar />
        <p className="lg:eyebrow lg:mt-16 lg:text-foreground/80">
          {complete
            ? t("Confirmation")
            : `${step === 1 ? t("Catégorie") : step === 2 ? t("Détails") : t("Récapitulatif")} · ${step} / 3`}
        </p>
        <Title italic={heading[1]} className="lg:mt-6 lg:text-[clamp(48px,6.1vw,88px)] lg:leading-[0.96]">
          {heading[0]}
        </Title>
        <div className="lg:mt-8 lg:flex lg:items-center lg:justify-between lg:border-t lg:border-foreground/22 lg:pt-6">
          <div className="lg:grid lg:w-[300px] lg:grid-cols-3 lg:gap-2">
            {[1, 2, 3].map((part) => (
              <span
                key={part}
                className={part <= step ? "lg:h-[3px] lg:bg-foreground" : "lg:h-[3px] lg:bg-foreground/25"}
              />
            ))}
          </div>
          <Button
            asChild
            variant="outline"
            className="lg:h-11 lg:border-foreground/22 lg:text-foreground lg:hover:bg-foreground/10"
          >
            <Link to="/demandes">{t("Fermer")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
