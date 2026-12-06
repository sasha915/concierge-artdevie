import { expect, test } from "bun:test";
import { addressValues, cityFromTimezone, experienceValues, instagramValue, isExperiencePublishable, isOfferCurrent, isPublishable, offerValues, prestataireValues, sortForMember, websiteValue, type CuTask } from "./carnet-rules";

const options = (names: string[]) => names.map((name, i) => ({ id: `opt-${name}`, name, orderindex: i }));

function task(over: Partial<{ status: string; visible: unknown; categorie: number | null; extra: CuTask["custom_fields"] }> = {}): CuTask {
  return {
    id: "t1",
    name: " Kinugawa Matignon ",
    status: { status: over.status ?? "recommandé" },
    custom_fields: [
      { id: "c", name: "Catégorie", type: "drop_down", value: over.categorie === undefined ? 0 : over.categorie, type_config: { options: options(["Tables", "Nuits", "Séjours"]) } },
      { id: "v", name: "Visible membres", type: "checkbox", value: over.visible === undefined ? "true" : over.visible },
      { id: "s", name: "Spécialité", type: "labels", value: ["opt-Japonais"], type_config: { options: options(["Japonais", "Italien"]) } },
      { id: "o", name: "Occasions", type: "labels", value: ["opt-Discrétion", "opt-Inconnu"], type_config: { options: options(["Dîner d'affaires", "Discrétion"]) } },
      { id: "vi", name: "Ville", type: "drop_down", value: 1, type_config: { options: options(["Saint-Tropez", "Paris"]) } },
      { id: "g", name: "Gamme", type: "drop_down", value: "opt-€€€", type_config: { options: options(["€€", "€€€"]) } },
      { id: "e", name: "Emplacement", type: "location", value: { formatted_address: "1 bis Rue Jean Mermoz, 75008 Paris", location: { lat: 48.87, lng: 2.31 } } },
      { id: "l", name: "Lien (site / Instagram)", type: "url", value: "kinu-gawa.com" },
      { id: "f", name: "Présentation membres FR", type: "text", value: "  Une table japonaise.  " },
      { id: "n", name: "Note interne", type: "emoji", value: 5 },
      { id: "cc", name: "Conditions & commission", type: "text", value: "10 %" },
      ...(over.extra ?? []),
    ],
  };
}

test("seules les adresses recommandées, visibles et bien rangées partent", () => {
  expect(isPublishable(task())).toBe(true);
  expect(isPublishable(task({ status: "à qualifier" }))).toBe(false);
  expect(isPublishable(task({ visible: false }))).toBe(false);
  expect(isPublishable(task({ visible: null }))).toBe(false);
  expect(isPublishable(task({ categorie: null }))).toBe(false);
});

test("valeurs copiées sans aucun champ interne", () => {
  const v = addressValues(task())!;
  expect(v).toEqual({
    clickup_task_id: "t1",
    name: "Kinugawa Matignon",
    category: "Tables",
    city: "Paris",
    address: "1 bis Rue Jean Mermoz, 75008 Paris",
    latitude: 48.87,
    longitude: 2.31,
    specialties: ["Japonais"],
    occasions: ["Discrétion"],
    price_range: "€€€",
    website: "https://kinu-gawa.com/",
    instagram: null,
    presentation_fr: "Une table japonaise.",
    presentation_en: null,
  });
  expect(JSON.stringify(v)).not.toContain("10 %");
});

test("liens : https ajouté, schémas exotiques refusés", () => {
  expect(websiteValue({ id: "l", name: "Lien", type: "url", value: "https://instagram.com/x" })).toBe("https://instagram.com/x");
  expect(websiteValue({ id: "l", name: "Lien", type: "url", value: "javascript:alert(1)" })).toBeNull();
  expect(websiteValue({ id: "l", name: "Lien", type: "url", value: "" })).toBeNull();
});

test("tri : la ville du membre d'abord", () => {
  const rows = [{ name: "B", city: "Londres" }, { name: "C", city: "Paris" }, { name: "A", city: "Paris" }];
  expect(sortForMember(rows, "Paris").map((r) => r.name)).toEqual(["A", "C", "B"]);
  expect(sortForMember(rows, null).map((r) => r.name)).toEqual(["A", "B", "C"]);
  expect(cityFromTimezone("Europe/London")).toBe("Londres");
  expect(cityFromTimezone("Pacific/Fiji")).toBeNull();
});

test("site : le champ « Site web » prime, l'ancien nom reste lu en repli", () => {
  const t = task();
  t.custom_fields = t.custom_fields!.map((f) => (f.id === "l" ? { ...f, name: "Site web", value: "https://www.chezgala.com" } : f));
  expect(addressValues(t)!.website).toBe("https://www.chezgala.com/");
  expect(addressValues(task())!.website).toBe("https://kinu-gawa.com/");
});

test("instagram : profil seul, autres sites refusés", () => {
  const f = (value: string) => ({ id: "i", name: "Instagram", type: "url", value });
  expect(instagramValue(f("https://www.instagram.com/casa_amor__/?hl=fr"))).toBe("https://www.instagram.com/casa_amor__/");
  expect(instagramValue(f("instagram.com/chez.gala"))).toBe("https://www.instagram.com/chez.gala/");
  expect(instagramValue(f("https://evil.com/instagram.com/x"))).toBeNull();
  expect(instagramValue(f("https://www.instagram.com/"))).toBeNull();
  const t = task({ extra: [f("https://www.instagram.com/kinugawaizakaya/")] });
  expect(addressValues(t)!.instagram).toBe("https://www.instagram.com/kinugawaizakaya/");
});

function experience(over: Partial<{ status: string; visible: unknown }> = {}): CuTask {
  return {
    id: "x1",
    name: " Croisière privée sur la Seine ",
    status: { status: over.status ?? "prête" },
    custom_fields: [
      { id: "c", name: "Catégorie", type: "drop_down", value: 2, type_config: { options: options(["Tables", "Nuits", "Événements"]) } },
      { id: "v", name: "Visible membres", type: "checkbox", value: over.visible === undefined ? true : over.visible },
      { id: "vi", name: "Ville", type: "drop_down", value: 0, type_config: { options: options(["Paris"]) } },
      { id: "d", name: "Durée", type: "short_text", value: "2 heures" },
      { id: "k", name: "Capacité", type: "short_text", value: "jusqu'à 12 personnes" },
      { id: "f", name: "Présentation membres FR", type: "text", value: "Paris depuis la Seine." },
      { id: "r", name: "Réalisée par", type: "list_relationship", value: [{ id: "p1", name: "Marins de Paris" }] },
      { id: "co", name: "Coût", type: "currency", value: 900 },
      { id: "pv", name: "Prix de vente", type: "currency", value: 1400 },
      { id: "fo", name: "Formule", type: "drop_down", value: 0, type_config: { options: options(["À la carte"]) } },
    ],
  };
}

test("expériences : prêtes, visibles et rangées seulement", () => {
  expect(isExperiencePublishable(experience())).toBe(true);
  expect(isExperiencePublishable(experience({ status: "proposée" }))).toBe(true);
  expect(isExperiencePublishable(experience({ status: "idée" }))).toBe(false);
  expect(isExperiencePublishable(experience({ status: "à chiffrer" }))).toBe(false);
  expect(isExperiencePublishable(experience({ visible: false }))).toBe(false);
});

test("expériences : ni prestataire, ni coût, ni prix copiés", () => {
  const v = experienceValues(experience())!;
  expect(v).toEqual({
    clickup_task_id: "x1",
    name: "Croisière privée sur la Seine",
    category: "Événements",
    city: "Paris",
    address: null,
    latitude: null,
    longitude: null,
    duration: "2 heures",
    capacity: "jusqu'à 12 personnes",
    season: null,
    occasions: [],
    presentation_fr: "Paris depuis la Seine.",
    presentation_en: null,
  });
  const json = JSON.stringify(v);
  expect(json).not.toContain("Marins");
  expect(json).not.toContain("900");
  expect(json).not.toContain("1400");
});

test("offres : échues le lendemain de leur date de fin", () => {
  expect(isOfferCurrent({ ends_on: null }, "2026-12-06")).toBe(true);
  expect(isOfferCurrent({ ends_on: "2026-12-06" }, "2026-12-06")).toBe(true);
  expect(isOfferCurrent({ ends_on: "2026-12-05" }, "2026-12-06")).toBe(false);
});

test("prestataires : coordonnées pour l'équipe, ni tarifs ni conditions", () => {
  const v = prestataireValues({
    id: "p1",
    name: " Marins de Paris ",
    status: { status: "à qualifier" },
    custom_fields: [
      { id: "m", name: "Métier", type: "drop_down", value: 1, type_config: { options: options(["Chef", "Yacht et bateau"]) } },
      { id: "t", name: "Téléphone réservation", type: "phone", value: "+33 6 00 00 00 00" },
      { id: "tn", name: "Tarifs négociés", type: "short_text", value: "1 200 € la croisière" },
      { id: "cc", name: "Conditions & commission", type: "text", value: "10 %" },
    ],
  });
  expect(v).toMatchObject({ name: "Marins de Paris", metier: "Yacht et bateau", phone: "+33 6 00 00 00 00", status: "à qualifier" });
  expect(JSON.stringify(v)).not.toContain("1 200");
  expect(JSON.stringify(v)).not.toContain("10 %");
});

// ---- Offres du moment (liste Carnet › Offres) ----
function offerTask(over: Partial<{ status: string; avantage: string | null; categorie: number | null; partenaire: string | null; adresse: string[]; experience: string[]; fin: string | null; validite: string | null }> = {}): CuTask {
  return {
    id: "o1",
    name: " Dessert offert ",
    status: { status: over.status ?? "publiée" },
    custom_fields: [
      { id: "c", name: "Catégorie", type: "drop_down", value: over.categorie === undefined ? 0 : over.categorie, type_config: { options: options(["Tables", "Nuits", "Séjours"]) } },
      { id: "a", name: "Avantage", type: "text", value: over.avantage === undefined ? "Dessert offert" : over.avantage },
      { id: "p", name: "Partenaire", type: "text", value: over.partenaire === undefined ? "Chef Dupont" : over.partenaire },
      { id: "l", name: "Lieu", type: "text", value: null },
      { id: "v", name: "Validité", type: "text", value: over.validite ?? null },
      { id: "d", name: "Date de fin", type: "date", value: over.fin ?? null },
      { id: "ra", name: "Adresse concernée", type: "list_relationship", value: (over.adresse ?? []).map((id) => ({ id, name: "x" })) },
      { id: "re", name: "Expérience concernée", type: "list_relationship", value: (over.experience ?? []).map((id) => ({ id, name: "x" })) },
    ],
  };
}
const links = {
  addresses: new Map([["cuA", { id: "app-a", name: "Kinugawa", category: "Tables", city: "Paris" }]]),
  experiences: new Map([["cuE", { id: "app-e", name: "Dîner privé", category: "Événements", city: "Paris" }]]),
};

test("offres : seules les offres publiées avec un avantage partent", () => {
  expect(offerValues(offerTask(), links)).not.toBeNull();
  expect(offerValues(offerTask({ status: "en préparation" }), links)).toBeNull();
  expect(offerValues(offerTask({ status: "terminée" }), links)).toBeNull();
  expect(offerValues(offerTask({ avantage: " " }), links)).toBeNull();
  expect(offerValues(offerTask({ categorie: null }), links)).toBeNull();
});

test("offres : rattachement, date de fin et validité déduite", () => {
  const v = offerValues(offerTask({ adresse: ["cuA"], partenaire: null, fin: String(Date.UTC(2026, 11, 31, 23, 30)) }), links)!;
  expect(v.address_id).toBe("app-a");
  expect(v.experience_id).toBeNull();
  expect(v.partner).toBe("Kinugawa");
  expect(v.place).toBe("Paris");
  expect(v.ends_on).toBe("2027-01-01");
  expect(v.validity).toBe("Jusqu’au 1er janvier");
  expect(v.title).toBe("Dessert offert");
  expect(offerValues(offerTask({ adresse: ["inconnue"] }), links)!.address_id).toBeNull();
});

test("offres : rattachée à une expérience, le partenaire saisi n'est jamais copié", () => {
  const v = offerValues(offerTask({ experience: ["cuE"], adresse: ["cuA"], categorie: null }), links);
  expect(v?.experience_id).toBe("app-e");
  expect(v?.address_id).toBeNull();
  expect(v?.partner).toBe("Art de Vie");
  expect(JSON.stringify(v)).not.toContain("Chef Dupont");
});
