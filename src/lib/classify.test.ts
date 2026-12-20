import { describe, expect, it } from "vitest";
import { classifyText, contractCategory, cpvCategory, europeCategory, fondsVertCategory } from "./classify";

describe("classifyText", () => {
  it("reconnaît un rond-point, avec ou sans tiret ni accent", () => {
    expect(classifyText("Aménagement du rond-point de la RD 12")).toBe("mobilite");
    expect(classifyText("Création d'un giratoire")).toBe("mobilite");
    expect(classifyText("ROND POINT DES ÉCOLES")).toBe("mobilite");
  });

  it("classe les risques avant le reste", () => {
    expect(classifyText("Travaux de protection contre les inondations de la voirie")).toBe("risques");
  });

  it("ne confond pas recyclage foncier et déchets", () => {
    expect(classifyText("Recyclage foncier de la friche Renault")).toBe("amenagement");
    expect(classifyText("Centre de recyclage des déchets")).toBe("nature");
  });

  it("renvoie null quand rien ne correspond", () => {
    expect(classifyText("Lot 3")).toBeNull();
  });
});

describe("cpvCategory", () => {
  it("prend le préfixe le plus long", () => {
    expect(cpvCategory("45233140-2")).toEqual({ category: "mobilite", confident: true });
    expect(cpvCategory("45210000-2")).toEqual({ category: "batiments", confident: false });
    expect(cpvCategory("12345678")).toBeNull();
  });
});

describe("contractCategory", () => {
  it("fait confiance au code CPV quand il est précis", () => {
    expect(contractCategory("Entretien des espaces verts des giratoires", "77310000-6")).toBe("nature");
  });

  it("lit l'objet quand le code CPV est vague", () => {
    expect(contractCategory("Construction d'un giratoire avenue Jean Jaurès", "45000000-7")).toBe("mobilite");
    expect(contractCategory("Construction du groupe scolaire", "45000000-7")).toBe("batiments");
    expect(contractCategory("Lot 2", "45000000-7")).toBe("batiments");
    expect(contractCategory("Lot 2", "")).toBe("services");
  });
});

describe("fondsVertCategory", () => {
  it("suit la démarche du Fonds vert", () => {
    expect(fondsVertCategory("Rénovation des parcs de luminaires d’éclairage public", "")).toBe("energie");
    expect(fondsVertCategory("Renaturation des villes et des villages", "")).toBe("nature");
    expect(fondsVertCategory("Développement des mobilités durables en zones rurales", "")).toBe("mobilite");
    expect(fondsVertCategory("Prévention des risques d’incendies de forêt et de végétation", "")).toBe("risques");
  });
});

describe("europeCategory", () => {
  it("préfère le texte à l'objectif quand il est parlant", () => {
    expect(europeCategory(["TO01"], "Achats de matériels sanitaires : masques")).toBe("social");
    expect(europeCategory(["TO04"], "Programme 2021")).toBe("energie");
  });
});
