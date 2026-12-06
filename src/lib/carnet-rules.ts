/**
 * Carnet d'adresses (5 décembre) : règles pures de la copie ClickUp → application (testées dans carnet-rules.test.ts).
 * Seules les adresses « recommandé » cochées « Visible membres » partent ; aucun champ interne n'est lu.
 */
import { isRequestCategory, type RequestCategory } from "./request-categories";

export const CARNET = {
  listId: "1200750000005137",
  status: "recommandé",
  fields: {
    categorie: "Catégorie",
    specialite: "Spécialité",
    ville: "Ville",
    gamme: "Gamme",
    occasions: "Occasions",
    emplacement: "Emplacement",
    lien: "Site web",
    /** Ancien nom du champ « Site web » (renommé le 6 décembre), lu en repli. */
    lienAncien: "Lien (site / Instagram)",
    instagram: "Instagram",
    visible: "Visible membres",
    presentationFr: "Présentation membres FR",
    presentationEn: "Présentation membres EN",
    photo: "Photo",
    demandesLiees: "Demandes liées",
  },
} as const;

type Option = { id: string; name?: string; label?: string; orderindex?: number | string };
export type CuField = { id: string; name: string; type: string; value?: unknown; type_config?: { options?: Option[] } };
export type CuTask = { id: string; name: string; status?: { status?: string }; custom_fields?: CuField[] };
export type CuAttachment = { id: string; url?: string; url_w_host?: string; mimetype?: string; extension?: string; title?: string };

export type AddressValues = {
  clickup_task_id: string;
  name: string;
  category: RequestCategory;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  specialties: string[];
  occasions: string[];
  price_range: string | null;
  website: string | null;
  instagram: string | null;
  presentation_fr: string | null;
  presentation_en: string | null;
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function field(task: CuTask, name: string): CuField | undefined {
  const wanted = norm(name);
  return task.custom_fields?.find((f) => norm(f.name) === wanted);
}

function optionName(o: Option | undefined): string | null {
  return (o?.name ?? o?.label ?? "").trim() || null;
}

/** Liste déroulante : la valeur est l'orderindex (ou l'identifiant) de l'option. */
export function dropdownValue(f: CuField | undefined): string | null {
  if (!f || f.value === null || f.value === undefined || f.value === "") return null;
  const options = f.type_config?.options ?? [];
  const v = f.value;
  const found = options.find((o) => o.id === v || (o.orderindex !== undefined && String(o.orderindex) === String(v)));
  return optionName(found);
}

/** Libellés (choix multiple) : la valeur est une liste d'identifiants d'options. */
export function labelValues(f: CuField | undefined): string[] {
  if (!f || !Array.isArray(f.value)) return [];
  const options = f.type_config?.options ?? [];
  return (f.value as unknown[])
    .map((v) => optionName(options.find((o) => o.id === (typeof v === "object" && v ? (v as Option).id : v))))
    .filter((x): x is string => !!x);
}

export function textValue(f: CuField | undefined): string | null {
  if (!f || typeof f.value !== "string") return null;
  return f.value.trim() || null;
}

export function checkboxValue(f: CuField | undefined): boolean {
  return f?.value === true || f?.value === "true";
}

export function locationValue(f: CuField | undefined): { address: string | null; latitude: number | null; longitude: number | null } {
  const v = (f?.value ?? null) as { formatted_address?: string; location?: { lat?: number; lng?: number } } | null;
  if (!v || typeof v !== "object") return { address: null, latitude: null, longitude: null };
  const lat = Number(v.location?.lat);
  const lng = Number(v.location?.lng);
  return {
    address: v.formatted_address?.trim() || null,
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lng) ? lng : null,
  };
}

/** Lien affichable : https ajouté si besoin, rien d'autre que http(s). */
export function websiteValue(f: CuField | undefined): string | null {
  const raw = textValue(f);
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, "")}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Première image du champ « Photo ». */
export function photoAttachment(f: CuField | undefined): CuAttachment | null {
  if (!f || !Array.isArray(f.value)) return null;
  const images = (f.value as CuAttachment[]).filter((a) => /^image\/(jpeg|png|webp)$/.test(a.mimetype ?? "") || /^(jpe?g|png|webp)$/i.test(a.extension ?? ""));
  return images[0] ?? null;
}

/** Une adresse part dans l'application seulement si elle est recommandée, cochée « Visible membres » et bien rangée. */
export function isPublishable(task: CuTask): boolean {
  if (norm(task.status?.status ?? "") !== norm(CARNET.status)) return false;
  if (!checkboxValue(field(task, CARNET.fields.visible))) return false;
  return isRequestCategory(dropdownValue(field(task, CARNET.fields.categorie)));
}

/** Lien Instagram : seulement un profil instagram.com, sans paramètres de suivi. */
export function instagramValue(f: CuField | undefined): string | null {
  const url = websiteValue(f);
  if (!url) return null;
  const u = new URL(url);
  if (!/^(www\.)?instagram\.com$/i.test(u.hostname)) return null;
  const handle = u.pathname.split("/").filter(Boolean)[0];
  return handle && /^[A-Za-z0-9._]{1,30}$/.test(handle) ? `https://www.instagram.com/${handle}/` : null;
}

/** Valeurs copiées dans l'application (aucune donnée interne). */
export function addressValues(task: CuTask): AddressValues | null {
  if (!isPublishable(task)) return null;
  const category = dropdownValue(field(task, CARNET.fields.categorie));
  if (!isRequestCategory(category)) return null;
  const place = locationValue(field(task, CARNET.fields.emplacement));
  return {
    clickup_task_id: task.id,
    name: task.name.trim(),
    category,
    city: dropdownValue(field(task, CARNET.fields.ville)),
    address: place.address,
    latitude: place.latitude,
    longitude: place.longitude,
    specialties: labelValues(field(task, CARNET.fields.specialite)),
    occasions: labelValues(field(task, CARNET.fields.occasions)),
    price_range: dropdownValue(field(task, CARNET.fields.gamme)),
    website: websiteValue(field(task, CARNET.fields.lien) ?? field(task, CARNET.fields.lienAncien)),
    instagram: instagramValue(field(task, CARNET.fields.instagram)),
    presentation_fr: textValue(field(task, CARNET.fields.presentationFr)),
    presentation_en: textValue(field(task, CARNET.fields.presentationEn)),
  };
}

/**
 * Expériences (6 décembre) : liste Conciergerie › Carnet › Expériences (l'ancienne « Offres & expériences »).
 * Une expérience part dans l'application si elle est prête (statut « prête », « proposée » ou « vendue »),
 * cochée « Visible membres » et rangée dans une catégorie connue. Ne sont jamais lus : « Réalisée par »
 * (le prestataire), Coût, Prix de vente, Marge, Formule, Cible, Type d'offre, Conditions & commission, Note interne.
 */
export const EXPERIENCES = {
  listId: "1200750000004759",
  statuses: ["prête", "proposée", "vendue"],
  fields: {
    categorie: "Catégorie",
    ville: "Ville",
    emplacement: "Emplacement",
    occasions: "Occasions",
    duree: "Durée",
    capacite: "Capacité",
    saison: "Saison ou dates",
    visible: "Visible membres",
    presentationFr: "Présentation membres FR",
    presentationEn: "Présentation membres EN",
    photo: "Photo",
  },
} as const;

/** Prestataires (6 décembre) : liste interne Carnet › Prestataires, lue par l'équipe seulement, jamais copiée en base. */
export const PRESTATAIRES = { listId: "1200750000009779" } as const;

export type TeamPrestataire = {
  id: string;
  name: string;
  status: string;
  metier: string | null;
  city: string | null;
  zone: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  instagram: string | null;
};

/** Fiche prestataire vue par l'équipe : coordonnées utiles, ni tarifs, ni conditions, ni note interne. */
export function prestataireValues(task: CuTask): TeamPrestataire {
  return {
    id: task.id,
    name: task.name.trim(),
    status: task.status?.status ?? "",
    metier: dropdownValue(field(task, "Métier")),
    city: dropdownValue(field(task, "Ville")),
    zone: textValue(field(task, "Zone d'intervention")),
    phone: textValue(field(task, "Téléphone réservation")),
    email: textValue(field(task, "E-mail")),
    website: websiteValue(field(task, "Site web")),
    instagram: instagramValue(field(task, "Instagram")),
  };
}

/** Nombre d'expériences prêtes à partir duquel l'onglet « Expériences » s'ouvre aux membres (décision du 6 décembre). */
export const EXPERIENCES_MIN = 8;

export type ExperienceValues = {
  clickup_task_id: string;
  name: string;
  category: RequestCategory;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  duration: string | null;
  capacity: string | null;
  season: string | null;
  occasions: string[];
  presentation_fr: string | null;
  presentation_en: string | null;
};

export function isExperiencePublishable(task: CuTask): boolean {
  const status = norm(task.status?.status ?? "");
  if (!EXPERIENCES.statuses.some((s) => norm(s) === status)) return false;
  if (!checkboxValue(field(task, EXPERIENCES.fields.visible))) return false;
  return isRequestCategory(dropdownValue(field(task, EXPERIENCES.fields.categorie)));
}

/** Valeurs d'une expérience copiées dans l'application : rien qui nomme le prestataire ni ne chiffre la prestation. */
export function experienceValues(task: CuTask): ExperienceValues | null {
  if (!isExperiencePublishable(task)) return null;
  const category = dropdownValue(field(task, EXPERIENCES.fields.categorie));
  if (!isRequestCategory(category)) return null;
  const place = locationValue(field(task, EXPERIENCES.fields.emplacement));
  return {
    clickup_task_id: task.id,
    name: task.name.trim(),
    category,
    city: dropdownValue(field(task, EXPERIENCES.fields.ville)),
    address: place.address,
    latitude: place.latitude,
    longitude: place.longitude,
    duration: textValue(field(task, EXPERIENCES.fields.duree)),
    capacity: textValue(field(task, EXPERIENCES.fields.capacite)),
    season: textValue(field(task, EXPERIENCES.fields.saison)),
    occasions: labelValues(field(task, EXPERIENCES.fields.occasions)),
    presentation_fr: textValue(field(task, EXPERIENCES.fields.presentationFr)),
    presentation_en: textValue(field(task, EXPERIENCES.fields.presentationEn)),
  };
}

/** Offre en cours : publiée et pas encore échue (date de fin incluse, heure de Paris). */
export function isOfferCurrent(offer: { ends_on?: string | null }, todayParis: string): boolean {
  return !offer.ends_on || offer.ends_on >= todayParis;
}

/**
 * Offres du moment (6 décembre, décision de Sasha) : liste Carnet › Offres, copiée dans public.offers comme les adresses.
 * Une offre part si elle est « publiée », porte un « Avantage » et une catégorie connue (la sienne, sinon celle de la fiche liée).
 * L'application ne fait plus que les montrer ; on les crée, modifie et termine dans ClickUp.
 */
export const OFFRES = {
  listId: "1200750000009781",
  status: "publiée",
  fields: {
    categorie: "Catégorie",
    avantage: "Avantage",
    partenaire: "Partenaire",
    lieu: "Lieu",
    validite: "Validité",
    dateFin: "Date de fin",
    adresse: "Adresse concernée",
    experience: "Expérience concernée",
    photo: "Photo",
  },
} as const;

/** Fiche du carnet déjà copiée dans l'application, retrouvée par son identifiant ClickUp. */
export type CarnetTarget = { id: string; name: string; category: string; city: string | null };

export type OfferValues = {
  clickup_task_id: string;
  title: string;
  promo: string;
  partner: string;
  place: string;
  validity: string;
  category: RequestCategory;
  address_id: string | null;
  experience_id: string | null;
  ends_on: string | null;
  published: true;
};

/** Relation ClickUp : identifiants des tâches liées. */
export function relationshipIds(f: CuField | undefined): string[] {
  if (!f || !Array.isArray(f.value)) return [];
  return (f.value as unknown[])
    .map((v) => (typeof v === "string" ? v : typeof v === "object" && v ? String((v as { id?: unknown }).id ?? "") : ""))
    .filter(Boolean);
}

/** Champ date ClickUp (millisecondes) → date de Paris AAAA-MM-JJ. */
export function parisDateValue(f: CuField | undefined): string | null {
  const ms = Number(f?.value);
  if (!f || f.value === null || f.value === "" || !Number.isFinite(ms) || ms <= 0) return null;
  return new Date(ms).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « Jusqu'au 31 décembre » à partir d'une date AAAA-MM-JJ. */
export function untilLabel(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `Jusqu’au ${d === 1 ? "1er" : d} ${MOIS[(m ?? 1) - 1]}`;
}

/**
 * Valeurs d'une offre copiées dans l'application. Rattachée à une expérience, l'offre ne garde jamais le partenaire
 * saisi dans ClickUp (il peut nommer le prestataire) : « Art de Vie » est enregistré à sa place.
 */
export function offerValues(task: CuTask, links: { addresses: Map<string, CarnetTarget>; experiences: Map<string, CarnetTarget> }): OfferValues | null {
  if (norm(task.status?.status ?? "") !== norm(OFFRES.status)) return null;
  const promo = textValue(field(task, OFFRES.fields.avantage));
  if (!promo) return null;
  const experience = relationshipIds(field(task, OFFRES.fields.experience)).map((id) => links.experiences.get(id)).find(Boolean) ?? null;
  // Une seule fiche par offre : l'expérience l'emporte (elle protège le nom du prestataire).
  const address = experience ? null : relationshipIds(field(task, OFFRES.fields.adresse)).map((id) => links.addresses.get(id)).find(Boolean) ?? null;
  const target = experience ?? address;
  const own = dropdownValue(field(task, OFFRES.fields.categorie));
  const category = isRequestCategory(own) ? own : target && isRequestCategory(target.category) ? target.category : null;
  if (!category) return null;
  const ends_on = parisDateValue(field(task, OFFRES.fields.dateFin));
  const partner = experience ? "Art de Vie" : textValue(field(task, OFFRES.fields.partenaire)) ?? address?.name ?? "Art de Vie";
  return {
    clickup_task_id: task.id,
    title: task.name.trim(),
    promo: promo.slice(0, 80),
    partner: partner.slice(0, 120),
    place: (textValue(field(task, OFFRES.fields.lieu)) ?? target?.city ?? "").slice(0, 120),
    validity: (textValue(field(task, OFFRES.fields.validite)) ?? (ends_on ? untilLabel(ends_on) : "Offre du moment")).slice(0, 80),
    category,
    address_id: address?.id ?? null,
    experience_id: experience?.id ?? null,
    ends_on,
    published: true,
  };
}

/** Tri pour le membre : sa ville d'abord, puis par nom. */
export function sortForMember<T extends { city: string | null; name: string }>(rows: T[], memberCity: string | null): T[] {
  const city = memberCity ? norm(memberCity) : null;
  return [...rows].sort((a, b) => {
    const ca = city && a.city && norm(a.city) === city ? 0 : 1;
    const cb = city && b.city && norm(b.city) === city ? 0 : 1;
    return ca - cb || a.name.localeCompare(b.name, "fr");
  });
}

/** Ville du membre déduite de son fuseau (Europe/Paris → Paris), pour mettre ses adresses en tête. */
const CITY_BY_TZ: Record<string, string> = {
  "Europe/Paris": "Paris",
  "Europe/London": "Londres",
  "Europe/Monaco": "Monaco",
  "Asia/Dubai": "Dubaï",
  "America/New_York": "New York",
  "America/Sao_Paulo": "São Paulo",
  "Africa/Casablanca": "Marrakech",
  "Europe/Madrid": "Marbella",
  "Europe/Athens": "Athènes",
};
export function cityFromTimezone(tz: string | null | undefined): string | null {
  return (tz && CITY_BY_TZ[tz]) || null;
}
