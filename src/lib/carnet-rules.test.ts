import { expect, test } from "bun:test";
import { addressValues, cityFromTimezone, instagramValue, isPublishable, sortForMember, websiteValue, type CuTask } from "./carnet-rules";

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
