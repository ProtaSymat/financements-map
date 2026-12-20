import { describe, expect, it } from "vitest";
import { contactOf, roadPattern } from "./inspect";
import { amountOf } from "./boamp";

describe("roadPattern", () => {
  it("reconnaît les écritures d'une route départementale sans confondre les numéros voisins", () => {
    const re = roadPattern("D23")!;
    expect(["travaux rd 23", "rd23 giratoire", "route departementale n° 23", "sur la d23."].every((t) => re.test(t))).toBe(true);
    expect(["rd230", "rd 123", "d23e1"].some((t) => re.test(t))).toBe(false);
  });
  it("reconnaît une route nationale", () => {
    expect(roadPattern("N12")!.test("rn 12 - pont pr16")).toBe(true);
  });
});

describe("amountOf", () => {
  it("lit le montant total des anciens avis", () => {
    expect(amountOf('{"MONTANT": {"@DEVISE": "EUR", "#text": "72921"}, "LOT": {"VALEUR": {"#text": "13166"}}}')).toEqual({ amount: 72921, ceiling: false });
  });
  it("lit le montant total des avis eForms", () => {
    expect(amountOf('{"cbc:TotalAmount": {"@currencyID": "EUR", "#text": "900000"}, "cbc:PayableAmount": {"#text": "250000"}}')).toEqual({ amount: 900000, ceiling: false });
  });
  it("signale un plafond d'accord-cadre", () => {
    expect(amountOf('{"efbc:OverallMaximumFrameworkContractsAmount": {"#text": "400000"}}')).toEqual({ amount: 400000, ceiling: true });
  });
  it("renvoie null sans montant", () => {
    expect(amountOf('{"OBJET": "rn 12"}')).toBeNull();
  });
});

describe("contactOf", () => {
  it("formule le destinataire", () => {
    expect(contactOf("Madame, Monsieur le Maire de Lunel")).toBe("au maire de Lunel");
    expect(contactOf("Madame, Monsieur le Président du Département (Eure)")).toBe("au président du Département (Eure)");
  });
});
