import { describe, expect, it } from "vitest";
import type { Funding } from "../types";
import { mergeDuplicates, nameKey } from "./dedupe";

const base: Funding = {
  id: "a",
  source: "subventions",
  category: "social",
  title: "Aide au fonctionnement",
  amount: 12000,
  year: 2023,
  beneficiary: "Association Les Amis du Théâtre",
  place: "Rennes",
  position: { lat: 48.11, lng: -1.68 },
  precision: "commune",
};

describe("mergeDuplicates", () => {
  it("garde une seule fois une subvention publiée par deux sources qui se recoupent", () => {
    const twin: Funding = { ...base, id: "b", source: "collectivites", beneficiary: "LES AMIS DU THEATRE", precision: "cited", url: "https://exemple.fr" };
    const merged = mergeDuplicates([base], [twin]);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("b");
    expect(merged[0].alsoIn).toEqual(["subventions"]);
  });

  it("ne fusionne pas deux sources sans lien", () => {
    const other: Funding = { ...base, id: "c", source: "fondsvert" };
    expect(mergeDuplicates([base], [other])).toHaveLength(2);
  });

  it("ne fusionne pas des montants ou des années différents", () => {
    expect(mergeDuplicates([base], [{ ...base, id: "d", source: "collectivites", amount: 12500 }])).toHaveLength(2);
    expect(mergeDuplicates([base], [{ ...base, id: "e", source: "collectivites", year: 2022 }])).toHaveLength(2);
  });

  it("ignore les montants non publiés", () => {
    const unknown: Funding = { ...base, amount: 0, amountUnknown: true };
    expect(mergeDuplicates([unknown], [{ ...unknown, id: "f", source: "collectivites" }])).toHaveLength(2);
  });

  it("rapproche les noms malgré la forme juridique et la casse", () => {
    expect(nameKey("Association Les Amis du Théâtre")).toBe(nameKey("LES AMIS DU THEATRE"));
    expect(nameKey("Commune de Saint-Lô")).toBe(nameKey("SAINT LO"));
  });
});
