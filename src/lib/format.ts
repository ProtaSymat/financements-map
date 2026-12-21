const nf = new Intl.NumberFormat("fr-FR");
const n1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const fmt = (n: number) => nf.format(n);

export const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n >= 2 ? many : one}`;

export function euros(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${n1.format(n / 1e9)} Md€`;
  if (a >= 1e6) return `${n1.format(n / 1e6)} M€`;
  if (a >= 1e4) return `${nf.format(Math.round(n / 1e3))} k€`;
  return `${nf.format(Math.round(n))} €`;
}

export const eurosFull = (n: number) => `${nf.format(Math.round(n))} €`;

export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'");
}

export function tidyTitle(s: string): string {
  const clean = s
    .replace(/^\s*\d{2}[A-Za-z]{0,3}\d{3,}[A-Za-z0-9]*\s*[-–:]\s*/, "")
    .replace(/^\s*[([](?=[^)\]]*\d)[A-Za-z0-9/._ -]{5,}[)\]]\s*[-–:]?\s*/, "")
    .replace(/^\s*(?=[A-Z0-9/._-]*\d)(?=[A-Z0-9/._-]*[A-Z])[A-Z0-9/._-]{6,}\s*[-–:]\s*/, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = clean.split(/\s+/).filter((w) => /^\p{L}/u.test(w) && w.length > 2);
  const capped = words.filter((w) => /^\p{Lu}\p{Ll}/u.test(w.replace(/^\p{L}['’]/u, "")) || /^\p{Lu}['’]\p{Lu}\p{Ll}/u.test(w));
  const connector = /(^|\s)(Pour|Sur|Aux|Les|Des|Une?|Avec|Dans|Du|De|La|Le|Et|En|Au|Par)(\s|$)/.test(clean.split(/\s+/).slice(1).join(" "));
  if (words.length >= 4 && connector && capped.length / words.length >= 0.75) {
    const lower = clean.replace(/\p{L}+/gu, (w) => (w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase()));
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  const letters = clean.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length > 6 && letters === letters.toUpperCase()) {
    const lower = clean.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export const amountText = (f: { amount: number; amountUnknown?: boolean }) => (f.amountUnknown ? "montant non publié" : euros(f.amount));
