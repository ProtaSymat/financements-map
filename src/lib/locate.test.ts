import { describe, expect, it } from "vitest";
import type { Commune } from "../types";
import { communeFinder } from "./locate";

const c = (code: string, nom: string, postcodes: string[]): Commune => ({ code, nom, postcodes, position: { lat: 0, lng: 0 } });
const zone = [c("31069", "Blagnac", ["31700"]), c("31056", "Beauzelle", ["31700"]), c("31467", "Saint-Lys", ["31470"]), c("31001", "Agassac", ["31230"])];

describe("communeFinder", () => {
  const f = communeFinder(zone);

  it("trouve la commune citée dans l'objet du marché", () => {
    expect(f.find("RD 2 - COMMUNE DE BLAGNAC - AMENAGEMENT D'UN GIRATOIRE")?.code).toBe("31069");
    expect(f.find("Voirie à St Lys, chemin du Moulin")?.code).toBe("31467");
  });

  it("ne confond pas un nom avec un morceau de mot", () => {
    expect(f.find("Travaux à Blagnacois")).toBeNull();
  });

  it("utilise le code commune du lieu d'exécution, jamais le code postal", () => {
    expect(f.find("Entretien des espaces verts", "31056")?.code).toBe("31056");
    expect(f.find("Entretien des espaces verts", "31470")).toBeNull();
  });

  it("ne prend pas un nom de département pour une commune", () => {
    const g = communeFinder([c("97411", "Saint-Denis", ["97400"]), c("93066", "Saint-Denis", ["93200"]), c("31555", "Toulouse", ["31000"])]);
    expect(g.find("Convention SI MDPH 2019-SEINE-SAINT-DENIS")).toBeNull();
    expect(g.find("Aide au club de Saint-Denis")?.nom).toBe("Saint-Denis");
    expect(communeFinder([c("31069", "Blagnac", ["31700"]), c("31250", "Garonne", [])]).find("Département de la Haute-Garonne, aide à Blagnac")?.code).toBe("31069");
  });
});
