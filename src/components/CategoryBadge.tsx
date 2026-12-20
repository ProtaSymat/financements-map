import type { CategoryKey } from "../types";
import { CATEGORIES } from "../lib/categories";

export function CategoryBadge({ category, size = 22 }: { category: CategoryKey; size?: number }) {
  const c = CATEGORIES[category];
  const icon = Math.round(size * 0.62);
  return (
    <span className="cat-badge" style={{ width: size, height: size, background: c.color }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={icon} height={icon} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {c.icon.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </span>
  );
}
