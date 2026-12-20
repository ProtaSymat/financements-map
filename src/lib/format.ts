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
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const letters = clean.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length > 6 && letters === letters.toUpperCase()) {
    const lower = clean.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return clean;
}

export const amountText = (f: { amount: number; amountUnknown?: boolean }) => (f.amountUnknown ? "montant non publié" : euros(f.amount));
