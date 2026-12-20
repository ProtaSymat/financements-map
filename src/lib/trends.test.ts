import { describe, expect, it } from "vitest";
import type { Funding } from "../types";
import { shift, trendsOf } from "./trends";

const f = (id: string, year: number, amount: number, category: Funding["category"], title: string): Funding => ({
  id,
  source: "marches",
  category,
  title,
  amount,
  year,
  beneficiary: "Commune",
  place: "X",
  position: { lat: 0, lng: 0 },
  precision: "buyer",
});

describe("trendsOf", () => {
  const items = [
    f("a", 2019, 100, "mobilite", "Voirie rue A"),
    f("b", 2020, 100, "mobilite", "Voirie rue B"),
    f("c", 2023, 50, "mobilite", "Voirie rue C"),
    f("d", 2023, 200, "risques", "Construction d'une digue contre les crues"),
    f("e", 2024, 150, "risques", "Bassin de rétention des eaux pluviales"),
  ];
  const t = trendsOf(items, 2024)!;

  it("compares recent and earlier shares", () => {
    expect(t.recentFrom).toBe(2022);
    const risques = t.categories.find((c) => c.category === "risques")!;
    const mobilite = t.categories.find((c) => c.category === "mobilite")!;
    expect(shift(risques)).toBe("up");
    expect(shift(mobilite)).toBe("down");
  });

  it("finds flood-related projects", () => {
    const flood = t.themes.find((th) => th.theme.id === "inondation")!;
    expect(flood.count).toBe(2);
    expect(flood.total).toBe(350);
    expect(flood.first).toBe(2023);
  });
});
