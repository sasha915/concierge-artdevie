import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, MessageCircle, Plus } from "lucide-react";
import { AppShell, Logo, TopBar } from "@/components/art-de-vie/app-shell";
import { EmptyState, Photo, StatusBadge } from "@/components/art-de-vie/cards";
import { Counter, PillAction, StatusTimeline, Title } from "@/components/art-de-vie/v3";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatDate,
  formatShortDate,
  formatTime,
  imageFor,
  addressPhoto,
  type Address,
  experiencePhoto,
  type Experience,
  type Profile,
  type RequestItem, requestPhoto } from "@/data/art-de-vie";
import { addressesQuery, experiencesQuery, hotlineQuery, profileQuery, requestsQuery } from "@/lib/adv-queries";
import { cityFromTimezone, sortForMember } from "@/lib/carnet-rules";
import { ExperienceCard, OffersNow } from "@/components/art-de-vie/carnet";
import { WELCOME_LATER_KEY } from "@/components/art-de-vie/welcome";
import vendome from "@/assets/v3/place-vendome.jpg.asset.json";
import { locale, t, tPair } from "@/lib/i18n";
import { isActiveRequest, orderForDisplay } from "@/lib/request-order";
import { getTimeZone, minutesIn, todayIn } from "@/lib/timezone";
import { useDelegation } from "@/components/art-de-vie/use-delegation";
import { DelegateHome } from "@/components/art-de-vie/delegate";
import { Avatar, useMyAvatar } from "@/components/art-de-vie/avatar";
import { hasAssignedConcierge } from "@/lib/plan-rules";

export const Route = createFileRoute("/_authenticated/")({
  beforeLoad: async () => {
    // Comptes d'équipe : pas d'accueil membre ni de carte, direction l'espace équipe.
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { data } = await supabase.rpc("is_team", { _user_id: auth.user.id });
    if (data === true) throw redirect({ to: "/admin-connexion", replace: true });
    // Lot 6.4 : questionnaire d'accueil tant qu'il n'est pas terminé, sauf « Plus tard » pendant la session.
    let later = false;
    try { later = sessionStorage.getItem(WELCOME_LATER_KEY) === "1"; } catch { /* stockage indisponible */ }
    if (!later) {
      const { data: profile } = await supabase.from("profiles").select("onboarded_at").eq("id", auth.user.id).maybeSingle();
      if (profile && !profile.onboarded_at) throw redirect({ to: "/bienvenue", replace: true });
    }
  },
  head: () => ({
    meta: [
      { title: t("Accueil — Art de Vie") },
      { name: "description", content: t("Votre conciergerie privée : vos demandes et nos offres.") },
    ],
  }),
  component: Home,
});

/** Cercle d'action V4 : contour fin sur panneau sombre, ou beige plein. */
function Ring({ diagonal = true, solid = false, className = "" }: { diagonal?: boolean; solid?: boolean; className?: string }) {
  const Icon = diagonal ? ArrowUpRight : ArrowRight;
  return (
    <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-full ${solid ? "bg-primary text-primary-foreground" : "border border-foreground/24 text-foreground"} ${className}`}>
      <Icon className="size-4" />
    </span>
  );
}

/** Demande en cours : carte beige (V4), photo au-dessus sur ordinateur. */
function CurrentRequest({ item }: { item: RequestItem }) {
  return (
    <Link
      to="/demandes/$requestId"
      params={{ requestId: item.id }}
      className="block h-full rounded-[24px] bg-primary p-[18px] text-primary-foreground transition-transform active:scale-[0.98] md:flex md:gap-3 md:rounded-[28px] md:p-3 lg:flex-col lg:gap-0"
    >
      <Photo src={requestPhoto(item)} alt={item.title} category={item.category} className="hidden md:block md:min-h-[260px] md:w-[300px] md:shrink-0 md:rounded-[18px] lg:h-[250px] lg:min-h-0 lg:w-auto lg:rounded-[20px]" />
      <span className="block md:min-w-0 md:flex-1 md:self-center md:px-2 md:py-2 lg:mt-auto lg:flex-none lg:self-auto lg:px-3 lg:pb-1 lg:pt-5">
        <span className="flex items-center justify-between gap-3">
          <span className="eyebrow text-ink-soft">{t("Demande en cours")}</span>
          <span className="inline-flex h-[26px] items-center rounded-full bg-primary-foreground px-[11px] text-[12px] font-medium text-primary">{t(item.status)}</span>
        </span>
        <span className="mt-3.5 block text-[28px] leading-[1.08] tracking-[-0.04em] md:mt-4 md:text-[32px]">{item.title}</span>
        <span className="mt-1.5 block text-[14px] leading-5 text-ink-soft">
          {formatDate(item.scheduled_date)}
          {item.scheduled_time ? ` · ${formatTime(item.scheduled_time)}` : ""}
        </span>
        <span className="mt-4 block">
          <StatusTimeline status={item.status} onLight />
        </span>
        <span className="mt-5 hidden h-[52px] items-center justify-between rounded-full bg-primary-foreground pl-6 pr-2 text-[15px] font-medium text-primary lg:flex">
          {t("Suivre ma demande")}
          <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground"><ArrowRight className="size-4" /></span>
        </span>
      </span>
    </Link>
  );
}

function MiniMember({ profile }: { profile: Profile | null | undefined }) {
  const photo = useMyAvatar(!!profile);
  return (
    <div className="member-grain relative h-[66px] w-[104px] overflow-hidden rounded-[12px] border border-gold p-[9px] text-foreground lg:h-[90px] lg:w-[148px] lg:p-3">
      <div className="flex items-center justify-between gap-2">
        <Logo inverse className="h-[11px] w-auto lg:h-3" />
        <span className="hidden lg:inline-flex"><Avatar url={photo} name={profile?.full_name ?? ""} className="size-6 border border-gold/60 text-[8px]" /></span>
      </div>
      <p className="absolute bottom-[7px] left-[9px] font-display text-[12px] lg:bottom-3 lg:left-3 lg:text-[15px]">{profile?.plan ?? "—"}</p>
    </div>
  );
}

const tile = "flex min-h-[156px] min-w-0 flex-col justify-between gap-3 rounded-[24px] p-[14px] pl-[18px] transition-transform active:scale-[0.98] md:min-h-[176px] md:p-5 lg:min-h-[216px] lg:rounded-[28px] lg:p-6";

/** Adresse recommandée : carte photo (mobile, carrousel). */
function HomeAddress({ address }: { address: Address }) {
  return (
    <Link
      to="/adresses/$addressId"
      params={{ addressId: address.id }}
      className="relative flex h-[300px] w-[236px] shrink-0 flex-col md:w-auto justify-between overflow-hidden rounded-[24px] bg-panel p-3 pb-[18px] text-foreground transition-transform active:scale-[0.98]"
    >
      <Photo src={addressPhoto(address)} alt={address.name} category={address.category} className="absolute inset-0 h-full" />
      <span className="relative flex">
        <span className="dark-glass inline-flex h-[30px] items-center rounded-full px-3 text-[11px] font-semibold uppercase tracking-[0.13em]">{t(address.category)}</span>
      </span>
      <span className="relative block px-1.5">
        <span className="block text-[24px] leading-[1.1] tracking-[-0.035em]">{address.name}</span>
        {address.city && <span className="mt-1.5 block text-[13px] text-muted-foreground">{address.city}</span>}
      </span>
    </Link>
  );
}

/** Expérience : carte photo (mobile, carrousel), sans prestataire ni prix. */
function HomeExperience({ experience }: { experience: Experience }) {
  return (
    <Link
      to="/experiences/$experienceId"
      params={{ experienceId: experience.id }}
      className="relative flex h-[300px] w-[236px] shrink-0 flex-col md:w-auto justify-between overflow-hidden rounded-[24px] bg-panel p-3 pb-[18px] text-foreground transition-transform active:scale-[0.98]"
    >
      <Photo src={experiencePhoto(experience)} alt={experience.name} category={experience.category} className="absolute inset-0 h-full" />
      <span className="relative flex">
        <span className="dark-glass inline-flex h-[30px] items-center rounded-full px-3 text-[11px] font-semibold uppercase tracking-[0.13em]">{t(experience.category)}</span>
      </span>
      <span className="relative block px-1.5">
        <span className="block text-[24px] leading-[1.1] tracking-[-0.035em]">{experience.name}</span>
        {(experience.duration || experience.city) && <span className="mt-1.5 block text-[13px] text-muted-foreground">{[experience.duration, experience.city].filter(Boolean).join(" · ")}</span>}
      </span>
    </Link>
  );
}

/** Rang de liste (ordinateur) : vignette, surtitre, titre, mention, pastille, flèche. */
function Row({ to, params, image, category, title, meta, badge }: { to: "/demandes/$requestId" | "/adresses/$addressId"; params?: { requestId: string } | { addressId: string }; image: string | undefined; category: string; title: string; meta: string; badge?: React.ReactNode }) {
  return (
    <Link to={to} params={params as never} className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-5 border-b border-foreground/16 py-4 last:border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Photo src={image} alt={title} category={category} className="h-[96px] rounded-[16px]" />
      <span className="min-w-0">
        <span className="eyebrow block text-[11px] text-muted-foreground">{t(category)}</span>
        <span className="mt-2 block truncate text-[26px] leading-tight tracking-[-0.03em]">{title}</span>
        <span className="mt-1 block text-[14px] text-muted-foreground">{meta}</span>
      </span>
      <span className="flex items-center gap-3">{badge}<Ring className="size-11" /></span>
    </Link>
  );
}

/** Lot 5.4 : un proche autorisé a son propre accueil. */
function Home() {
  const { delegation } = useDelegation();
  if (delegation) return <DelegateHome delegation={delegation} />;
  return <MemberHome />;
}

function MemberHome() {
  const heroTitle = tPair("Votre conciergerie, à votre", "rythme.");
  const addressesTitle = tPair("Nos", "adresses.");
  const latestTitle = tPair("Vos dernières", "demandes.");
  const { data: requests = [], isPending: requestsPending } = useQuery(requestsQuery);
  const { data: allAddresses = [], isPending: addressesPending } = useQuery(addressesQuery);
  const experiencesTitle = tPair("Nos", "expériences.");
  const { data: allExperiences = [], isPending: experiencesPending } = useQuery(experiencesQuery);
  const { data: profile } = useQuery(profileQuery);
  // Adresses de la ville du membre en tête.
  const addresses = sortForMember(allAddresses, cityFromTimezone(profile?.timezone));
  // Expériences (6 décembre) : toujours présentes à l'accueil, même sans fiche (décision de Sasha).
  const experiences = sortForMember(allExperiences, cityFromTimezone(profile?.timezone));
  const [greeting, setGreeting] = useState("Bonjour");
  const [today, setToday] = useState("");
  // Salutation et date du jour dans la ville du membre.
  const memberTz = profile?.timezone;
  useEffect(() => {
    setGreeting(minutesIn(getTimeZone()) < 18 * 60 ? "Bonjour" : "Bonsoir");
    const d = new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", timeZone: getTimeZone() });
    setToday(d.charAt(0).toUpperCase() + d.slice(1));
  }, [memberTz]);
  const ordered = orderForDisplay(requests, todayIn());
  const upcoming = ordered.filter(isActiveRequest);
  const nextRequest = upcoming[0];
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || "";
  const conciergeFirstName = profile?.concierge_referent?.split(/\s+/)[0] ?? null;
  const whatsappDigits = profile?.concierge_whatsapp?.replace(/[^0-9]/g, "") ?? "";
  // Concierge attribué (Signature, Club) : nommé seulement si son nom et son WhatsApp sont sur la fiche.
  const showConcierge = hasAssignedConcierge(profile?.plan) && Boolean(conciergeFirstName) && whatsappDigits.length > 0;
  const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(t("Bonjour {name}, j’aimerais échanger avec vous.", { name: conciergeFirstName ?? "" }))}`;
  const { data: hotline } = useQuery({ ...hotlineQuery, enabled: !!profile && !showConcierge });
  const hotlineUrl = !showConcierge && hotline?.digits ? `https://wa.me/${hotline.digits}?text=${encodeURIComponent(t("Bonjour, j’aimerais échanger avec la conciergerie."))}` : null;
  const hello = `${t(greeting)}${firstName ? ` ${firstName}` : ""}`;

  return (
    <AppShell immersive>
      <div className="hidden md:mb-4 md:block lg:mb-5">
        <TopBar />
      </div>
      {/* Une colonne bornée à l'écran sur mobile : le carrousel d'offres défile au lieu d'élargir la page. */}
      <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-12">
        {/* Héros */}
        <section className={`relative flex min-h-[476px] flex-col justify-between overflow-hidden rounded-[28px] bg-panel p-[14px] pb-[18px] text-foreground md:min-h-[520px] md:p-8 lg:min-h-[540px] lg:p-9 ${nextRequest ? "lg:col-span-8" : "lg:col-span-12"}`}>
          <Photo src={vendome.url} alt={t("La place Vendôme à Paris")} hero eager className="absolute inset-0 h-full w-full" />
          <div className="relative md:hidden">
            <TopBar />
          </div>
          <div className="relative hidden items-start justify-between gap-4 md:flex">
            <p className="eyebrow text-muted-foreground">{today}</p>
            <span className="rounded-full border border-foreground/24 px-4 py-2 text-[14px]">{hello}</span>
          </div>
          <div className="relative px-1.5 md:px-0">
            <p className="eyebrow mb-3.5 text-muted-foreground md:hidden">{hello}</p>
            <Title as="h1" italic={heroTitle[1]} className="text-[46px] leading-none md:text-[72px] md:leading-[0.96] lg:max-w-[820px] lg:text-[clamp(56px,6vw,92px)] lg:leading-[0.98]">
              {heroTitle[0]}{" "}
            </Title>
            <p className="mt-6 hidden max-w-[520px] text-[18px] leading-7 text-foreground/90 md:block">
              {t("Suivez vos demandes et vos privilèges, ou contactez votre conciergerie en un geste.")}
            </p>
            <div className="mt-[22px] md:mt-7 md:flex md:flex-wrap md:gap-3">
              <PillAction asChild light plus className="w-full md:w-auto">
                <Link to="/demandes/nouvelle" search={{ offer: undefined }}>
                  {t("Nouvelle demande")}
                </Link>
              </PillAction>
              <Link to="/demandes" className="hidden h-[52px] items-center rounded-full border border-foreground/24 px-6 text-[15px] font-medium transition-colors hover:bg-foreground/10 md:inline-flex">
                {t("Mes demandes")}
              </Link>
            </div>
          </div>
        </section>

        {/* Demande en cours */}
        {requestsPending ? (
          <Skeleton className="h-[180px] rounded-[24px] bg-panel lg:col-span-4 lg:h-auto" />
        ) : nextRequest ? (
          <div className="lg:col-span-4">
            <CurrentRequest item={nextRequest} />
          </div>
        ) : null}

        {/* Tuiles */}
        <section aria-label={t("Votre activité")} className="grid grid-cols-2 gap-3 md:gap-4 lg:col-span-12 lg:grid-cols-4">
          <Link to="/demandes" className={`${tile} bg-panel text-foreground`}>
            <span className="flex justify-end"><Ring /></span>
            <span>
              {requestsPending ? <Skeleton className="h-[60px] w-14 bg-foreground/10" /> : <Counter value={upcoming.length} />}
              <span className="mt-1.5 block text-[14px] text-muted-foreground lg:text-[16px]">{t("demandes actives")}</span>
            </span>
          </Link>
          <Link to="/adresses" className={`${tile} border border-foreground/16 bg-glass text-foreground`}>
            <span className="flex justify-end"><Ring /></span>
            <span>
              {addressesPending ? <Skeleton className="h-[60px] w-14 bg-foreground/10" /> : <Counter value={allAddresses.length} />}
              <span className="mt-1.5 block text-[14px] text-muted-foreground lg:text-[16px]">{t("adresses recommandées")}</span>
            </span>
          </Link>
          <Link to="/membership" className={`${tile} border border-foreground/16 bg-glass text-foreground lg:border-0 lg:bg-panel`}>
            <span className="flex items-start justify-between gap-2"><MiniMember profile={profile} /><Ring className="hidden lg:flex" /></span>
            <span>
              <span className="eyebrow block whitespace-nowrap text-[10px] text-muted-foreground lg:text-[11px]">{t("Membership")}</span>
              <span className="mt-1.5 block text-[20px] leading-tight tracking-[-0.025em] lg:text-[28px]">{t("Votre carte")}</span>
            </span>
          </Link>
          {showConcierge ? (
            <a href={whatsappUrl} target="_blank" rel="noreferrer" className={`${tile} bg-panel text-foreground lg:border lg:border-foreground/16 lg:bg-glass`}>
              <span className="flex justify-end">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground"><MessageCircle className="size-4" /></span>
              </span>
              <span>
                <span className="eyebrow block whitespace-nowrap text-[10px] text-muted-foreground lg:text-[11px]">{t("Votre concierge")}</span>
                <span className="mt-1.5 block text-[18px] leading-tight tracking-[-0.02em] lg:text-[28px]">{t("Écrire à")} {conciergeFirstName}</span>
              </span>
            </a>
          ) : (
            /* Hors Signature : la hotline WhatsApp de la conciergerie ; à défaut, une demande écrite. */
            hotlineUrl ? (
              <a href={hotlineUrl} target="_blank" rel="noreferrer" className={`${tile} bg-panel text-foreground lg:border lg:border-foreground/16 lg:bg-glass`}>
                <span className="flex justify-end">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground"><MessageCircle className="size-4" /></span>
                </span>
                <span>
                  <span className="eyebrow block whitespace-nowrap text-[10px] text-muted-foreground lg:text-[11px]">{t("Votre conciergerie")}</span>
                  <span className="mt-1.5 block text-[18px] leading-tight tracking-[-0.02em] lg:text-[28px]">{t("Nous écrire sur WhatsApp")}</span>
                </span>
              </a>
            ) : (
            <Link to="/demandes/nouvelle" search={{ offer: undefined }} className={`${tile} bg-panel text-foreground lg:border lg:border-foreground/16 lg:bg-glass`}>
              <span className="flex justify-end">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground"><MessageCircle className="size-4" /></span>
              </span>
              <span>
                <span className="eyebrow block whitespace-nowrap text-[10px] text-muted-foreground lg:text-[11px]">{t("Votre conciergerie")}</span>
                <span className="mt-1.5 block text-[18px] leading-tight tracking-[-0.02em] lg:text-[28px]">{t("Nous écrire")}</span>
              </span>
            </Link>
            )
          )}
        </section>

        {/* 6 décembre : les offres en cours, adresses et expériences confondues ; une ligne l'indique quand il n'y en a pas. */}
        <div className="min-w-0 lg:col-span-12">
          <OffersNow scope="toutes" className="mt-3 px-2 md:mt-2 md:px-0" />
        </div>

        {/* Mobile : nos expériences en carrousel */}
        <section className="mt-6 min-w-0 md:order-last md:mt-4 lg:hidden">
            <div className="flex items-end justify-between gap-3 px-2 pb-4">
              <Title as="h2" italic={experiencesTitle[1]} className="text-[34px] leading-[1.04] text-primary md:text-[44px]">
                {experiencesTitle[0]}{" "}
              </Title>
              <Link to="/experiences" aria-label={t("Toutes nos expériences")} className="rounded-full">
                <Ring diagonal={false} className="size-11" />
              </Link>
            </div>
            <div className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 pb-1 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:[&>*:nth-child(n+4)]:hidden">
              {experiencesPending
                ? [0, 1].map((i) => <Skeleton key={i} className="h-[300px] w-[236px] shrink-0 rounded-[24px] bg-panel" />)
                : experiences.slice(0, 6).map((e) => <HomeExperience key={e.id} experience={e} />)}
            </div>
            {!experiencesPending && experiences.length === 0 && <EmptyState>{t("Nos premières expériences arrivent bientôt.")}</EmptyState>}
        </section>

        {/* Mobile : nos adresses en carrousel (5 décembre : les adresses passent avant les offres) */}
        <section className="mt-6 min-w-0 md:order-last md:mt-4 lg:hidden">
          <div className="flex items-end justify-between gap-3 px-2 pb-4">
            <Title as="h2" italic={addressesTitle[1]} className="text-[34px] leading-[1.04] text-primary md:text-[44px]">
              {addressesTitle[0]}{" "}
            </Title>
            <Link to="/adresses" aria-label={t("Toutes nos adresses")} className="rounded-full">
              <Ring diagonal={false} className="size-11" />
            </Link>
          </div>
          <div className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 pb-1 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:[&>*:nth-child(n+4)]:hidden">
            {addressesPending
              ? [0, 1].map((i) => <Skeleton key={i} className="h-[300px] w-[236px] shrink-0 rounded-[24px] bg-panel" />)
              : addresses.slice(0, 6).map((a) => <HomeAddress key={a.id} address={a} />)}
          </div>
          {!addressesPending && addresses.length === 0 && <EmptyState>{t("Aucune adresse pour le moment.")}</EmptyState>}
        </section>

        {/* Ordinateur : dernières demandes et nos adresses */}
        <section className="hidden md:block md:rounded-[28px] md:bg-panel md:p-6 lg:col-span-7 lg:p-7">
          <p className="eyebrow text-muted-foreground">{t("Demandes récentes")}</p>
          <div className="mt-4 flex items-end justify-between gap-4">
            <Title as="h2" italic={latestTitle[1]} className="text-[clamp(34px,3.2vw,52px)]">{latestTitle[0]}{" "}</Title>
            <Link to="/demandes" className="shrink-0 text-[14px] underline underline-offset-4">{t("Toutes les demandes")}</Link>
          </div>
          <div className="mt-4">
            {requestsPending ? <Skeleton className="h-60 bg-foreground/10" />
              : ordered.length ? ordered.slice(0, 3).map((item) => (
                  <Row key={item.id} to="/demandes/$requestId" params={{ requestId: item.id }} image={requestPhoto(item)} category={item.category} title={item.title} meta={formatDate(item.scheduled_date)} badge={<StatusBadge status={item.status} />} />
                ))
              : <EmptyState>{t("Aucune demande pour le moment.")}</EmptyState>}
          </div>
        </section>
        <section className="hidden lg:col-span-5 lg:block lg:rounded-[28px] lg:border lg:border-foreground/16 lg:bg-glass lg:p-7">
          <p className="eyebrow text-muted-foreground">{t("Carnet")}</p>
          <div className="mt-4 flex items-end justify-between gap-4">
            <Title as="h2" italic={addressesTitle[1]} className="whitespace-nowrap text-[clamp(34px,3.2vw,52px)]">{addressesTitle[0]}{" "}</Title>
            <Link to="/adresses" className="shrink-0 text-[14px] underline underline-offset-4">{t("Toutes nos adresses")}</Link>
          </div>
          <div className="mt-4">
            {addressesPending ? <Skeleton className="h-60 bg-foreground/10" />
              : addresses.length ? addresses.slice(0, 3).map((a) => (
                  <Row key={a.id} to="/adresses/$addressId" params={{ addressId: a.id }} image={addressPhoto(a)} category={a.category} title={a.name} meta={a.city ?? ""} />
                ))
              : <EmptyState>{t("Aucune adresse pour le moment.")}</EmptyState>}
          </div>
        </section>
        <section className="hidden lg:col-span-12 lg:block lg:rounded-[28px] lg:bg-panel lg:p-7">
            <p className="eyebrow text-muted-foreground">{t("Carnet")}</p>
            <div className="mt-4 flex items-end justify-between gap-4">
              <Title as="h2" italic={experiencesTitle[1]} className="whitespace-nowrap text-[clamp(34px,3.2vw,52px)]">{experiencesTitle[0]}{" "}</Title>
              <Link to="/experiences" className="shrink-0 text-[14px] underline underline-offset-4">{t("Toutes nos expériences")}</Link>
            </div>
            {experiences.length > 0
              ? <div className="mt-5 grid grid-cols-3 gap-4">{experiences.slice(0, 3).map((e) => <div key={e.id} className="h-full"><ExperienceCard experience={e} /></div>)}</div>
              : <div className="mt-4">{experiencesPending ? <Skeleton className="h-60 bg-foreground/10" /> : <EmptyState>{t("Nos premières expériences arrivent bientôt.")}</EmptyState>}</div>}
        </section>
      </div>
    </AppShell>
  );
}
