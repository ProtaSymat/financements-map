import { describe, expect, it } from "vitest";
import { DEFAULT_SHARE, decodeShare, encodeShare } from "./urlState";

describe("urlState", () => {
  it("fait l'aller-retour", () => {
    const s = {
      ...DEFAULT_SHARE,
      anchor: { pos: { lat: 43.60446, lng: 1.44425 }, label: "Toulouse (31)" },
      mode: "commune" as const,
      basemap: "ortho" as const,
      hiddenCategories: ["services" as const],
      query: "rond-point",
    };
    expect(decodeShare(`#${encodeShare(s)}`)).toEqual(s);
  });

  it("ignore les valeurs invalides", () => {
    const s = decodeShare("#p=abc&z=7&hc=foo,nature");
    expect(s.anchor).toBeNull();
    expect(s.radiusKm).toBe(5);
    expect(s.hiddenCategories).toEqual(["nature"]);
  });
});
