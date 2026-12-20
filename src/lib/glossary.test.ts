import { describe, expect, it } from "vitest";
import { annotate } from "./glossary";

const ids = (text: string) => annotate(text).filter((s) => s.term).map((s) => s.term!.id);

describe("annotate", () => {
  it("finds acronyms and phrases", () => {
    expect(ids("Lot 02 - gros oeuvre, accord-cadre UGAP")).toEqual(["lot", "accord-cadre", "ugap"]);
    expect(ids("Montant HT, Cc Interco Normandie Sud Eure")).toEqual(["ht", "cc"]);
    expect(ids("Aménagement de deux sections du reseu express vélo")).toEqual(["rev"]);
  });

  it("respects word boundaries and case", () => {
    expect(ids("Plus de lots pour la pluie, ça marche")).toEqual([]);
    expect(ids("une cantine scolaire")).toEqual([]);
    expect(ids("Réfection d'un ht mur")).toEqual([]);
  });

  it("keeps the whole text", () => {
    const text = "Fourniture via l'UGAP et le FCTVA";
    expect(annotate(text).map((s) => s.text).join("")).toBe(text);
  });
});
