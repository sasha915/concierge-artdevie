import restaurant from "@/assets/offers/restaurant.jpg";
import spa from "@/assets/offers/spa.jpg";
import hotel from "@/assets/offers/hotel.jpg";
import bassin from "@/assets/v3/bassin.jpg.asset.json";
import entreeDeNuit from "@/assets/v3/entree-de-nuit.jpg.asset.json";
import placeVendome from "@/assets/v3/place-vendome.jpg.asset.json";
import villageCotier from "@/assets/v3/village-cotier.jpg.asset.json";
import { getLang, locale, t } from "@/lib/i18n";
import { REQUEST_IMAGE } from "@/lib/request-images";

export type RequestStatus = "Nouvelle" | "En cours" | "Confirmée" | "Terminée" | "Annulée";

export type RequestItem = {
  id: string;
  category: string;
  status: RequestStatus;
  title: string;
  description: string;
  scheduled_date: string | null;
  scheduled_time: string | null;
  guests: number | null;
  concierge: string;
  concierge_id?: string | null;
  image_key: string;
  team_reply?: string | null;
  team_reply_at?: string | null;
  /** Lot 5.4 : proche qui a fait la demande au nom du membre. */
  delegate?: { full_name: string } | null;
  delegate_name?: string | null;
};

export type Offer = {
  id: string;
  category: string;
  promo: string;
  title: string;
  partner: string;
  place: string;
  validity: string;
  image_key: string;
  image_url?: string | null;
  /** 6 décembre (migration 0044) : fiche du carnet concernée et date de fin (incluse). */
  address_id?: string | null;
  experience_id?: string | null;
  ends_on?: string | null;
};

/** Carnet d'adresses (5 décembre) : adresse recommandée, copiée de ClickUp sans donnée interne. */
export type Address = {
  id: string;
  name: string;
  category: string;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  specialties: string[];
  occasions: string[];
  price_range: string | null;
  website: string | null;
  /** Profil Instagram (migration 0043) ; absent tant que la colonne n'existe pas. */
  instagram?: string | null;
  presentation_fr: string | null;
  presentation_en: string | null;
  photo_url: string | null;
};

/** Expérience (6 décembre) : prestation composée par la maison, copiée de ClickUp sans prestataire ni prix. */
export type Experience = {
  id: string;
  name: string;
  category: string;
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
  photo_url: string | null;
};

export type Invoice = {
  id: string;
  number: string;
  kind: string;
  issued_on: string;
  amount_cents: number;
  status: string;
  request_id?: string | null;
  service_cents?: number | null;
  commission_cents?: number | null;
  commission_rate?: number | null;
};

export type Profile = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  plan: string;
  role_label: string;
  concierge_referent: string | null;
  concierge_whatsapp: string | null;
  member_number: string;
  member_since: string;
  valid_until: string;
  notify_requests: boolean;
  notify_offers: boolean;
  notify_messages: boolean;
  language?: "fr" | "en";
  /** Fuseau horaire du membre (IANA), Paris par défaut. */
  timezone?: string;
};

const images: Record<string, string> = {
  restaurant,
  spa,
  hotel,
  "place-vendome": placeVendome.url,
  "village-cotier": villageCotier.url,
  "entree-de-nuit": entreeDeNuit.url,
  bassin: bassin.url,
};

export function imageFor(key: string | null | undefined): string | undefined {
  return key ? images[key] : undefined;
}

/**
 * Photo d'une demande : celle de sa catégorie (maquette V4), sinon la photo enregistrée.
 * Les demandes anciennes portent encore une photo d'offre (restaurant, hôtel, spa) : la catégorie l'emporte.
 */
export function requestPhoto(item: { category: string; image_key?: string | null }): string | undefined {
  return imageFor(REQUEST_IMAGE[item.category]) ?? imageFor(item.image_key);
}

/**
 * Photo d'une adresse du carnet (6 décembre) : la photo déposée dans ClickUp, sinon une photo d'ambiance
 * de sa catégorie, prise parmi les visuels de l'application (aucune image reprise d'un site tiers).
 */
const ADDRESS_FALLBACK: Record<string, string> = {
  Tables: "restaurant",
  Nuits: "entree-de-nuit",
  "Séjours": "hotel",
  Transferts: "place-vendome",
  "Bien-être": "spa",
};
export function addressPhoto(address: { photo_url: string | null; category: string }): string | undefined {
  return address.photo_url ?? imageFor(ADDRESS_FALLBACK[address.category]);
}

/** Photo d'une expérience : sa photo ClickUp, sinon la photo d'ambiance de sa catégorie (jamais une image d'un prestataire). */
export function experiencePhoto(experience: { photo_url: string | null; category: string }): string | undefined {
  return addressPhoto(experience);
}

/** Photo d'une offre : photo envoyée par l'équipe, sinon photo par code. */
export function offerImage(offer: Pick<Offer, "image_key" | "image_url">): string | undefined {
  return offer.image_url || imageFor(offer.image_key);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return t("Date à définir");
  return new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
}

/** « 20:30:00 » → « 20 h 30 » en français, « 20:30 » en anglais. */
export function formatTime(time: string | null | undefined): string {
  if (!time) return "";
  // Heure saisie librement (« 20h30 », « 9:00 », « Départ à 9h00 ») : seule une heure seule est mise en forme.
  const m = /^\s*(\d{1,2})\s*[:h]\s*(\d{2})(?::\d{2})?\s*$/i.exec(time);
  if (!m) return time.trim();
  const hh = (m[1] ?? "").padStart(2, "0");
  return getLang() === "en" ? `${hh}:${m[2]}` : `${hh} h ${m[2]}`;
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
}

export function formatMonth(iso: string | null | undefined): string {
  if (!iso) return "—";
  const label = new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatAmount(cents: number): string {
  if (getLang() === "en") {
    return (cents / 100).toLocaleString("en-GB", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 });
  }
  return `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AV";
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

export type Referral = {
  id: string;
  full_name: string;
  email: string;
  status: string;
  created_at: string;
};
