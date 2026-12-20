import { describe, expect, it } from "vitest";
import type { Commune, Funding } from "../types";
import { circleRadius, communeTotals, totalsOf } from "./aggregate";
import { matcher } from "./search";
import { euros, tidyTitle } from "./format";

const commune = (code: string, lat: number, lng: number): Commune => ({ code, nom: code, position: { lat, lng } });
const funding = (over: Partial<Funding>): Funding => ({
  id: Math.random().toString(36),
  source: "marches",
  category: "mobilite",
  title: "Projet",
  amount: 100,
  year: 2024,
  beneficiary: "Commune",
  place: "Ici",
  position: { lat: 45, lng: 5 },
  precision: "exact",
  ...over,
});

describe("totalsOf", () => {
  it("additionne par catégorie, par source et borne les années", () => {
    const t = totalsOf([funding({ amount: 100 }), funding({ amount: 50, category: "nature", source: "ademe", year: 2021 })]);
    expect(t.amount).toBe(150);
    expect(t.byCategory.nature).toEqual({ amount: 50, count: 1 });
    expect(t.bySource.marches.amount).toBe(100);
    expect(t.years).toEqual([2021, 2024]);
  });
});

describe("communeTotals", () => {
  it("rattache au code commune, sinon à la mairie la plus proche", () => {
    const a = commune("A", 45, 5);
    const b = commune("B", 45.1, 5.1);
    const rows = communeTotals(
      [
        funding({ communeCode: "B", amount: 10, category: "nature" }),
        funding({ position: { lat: 45.09, lng: 5.09 }, amount: 30 }),
        funding({ position: { lat: 45.001, lng: 5 }, amount: 5 }),
      ],
      [a, b],
    );
    expect(rows.map((r) => [r.commune.code, r.amount, r.main])).toEqual([
      ["B", 40, "mobilite"],
      ["A", 5, "mobilite"],
    ]);
  });
});

describe("matcher", () => {
  it("trouve un giratoire quand on cherche un rond-point", () => {
    const match = matcher("rond-point")!;
    expect(match(funding({ title: "Création d'un GIRATOIRE route de Lyon" }))).toBe(true);
    expect(match(funding({ title: "Réfection de la toiture" }))).toBe(false);
  });

  it("accepte plusieurs recherches séparées par une virgule", () => {
    const match = matcher("piscine, école")!;
    expect(match(funding({ title: "Groupe scolaire Jules Ferry" }))).toBe(true);
    expect(match(funding({ title: "Centre aquatique" }))).toBe(true);
  });

  it("ne filtre rien quand la recherche est vide", () => {
    expect(matcher("  ")).toBeNull();
  });
});

describe("format", () => {
  it("abrège les montants", () => {
    expect(euros(950)).toBe("950 €");
    expect(euros(125_000)).toBe("125 k€");
    expect(euros(2_400_000)).toBe("2,4 M€");
  });

  it("nettoie les objets en majuscules et le HTML", () => {
    expect(tidyTitle("TRAVAUX DE VOIRIE<br />")).toBe("Travaux de voirie");
    expect(tidyTitle("Pose de 3 bornes IRVE")).toBe("Pose de 3 bornes IRVE");
    expect(tidyTitle("22M0270PA - REAMENAGEMENT DU GIRATOIRE NORD")).toBe("Reamenagement du giratoire nord");
  });
});

describe("circleRadius", () => {
  it("donne une surface proportionnelle au montant", () => {
    expect(circleRadius(0, 100)).toBe(4);
    expect(circleRadius(100, 100)).toBe(30);
    expect(circleRadius(25, 100)).toBe(17);
  });
});
