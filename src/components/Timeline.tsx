import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import type { Funding } from "../types";
import { CATEGORIES, CATEGORY_KEYS } from "../lib/categories";
import { euros, plural } from "../lib/format";

interface Props {
  items: Funding[];
  yearFrom: number | null;
  yearTo: number | null;
  onRange: (from: number | null, to: number | null) => void;
}

interface Bar {
  year: number;
  amount: number;
  count: number;
  marches: number;
  top: { label: string; amount: number }[];
}

const STORAGE = "fm-timeline-open";
const STEP_MS = 1100;

function barsOf(items: Funding[]): Bar[] {
  const by = new Map<number, Funding[]>();
  for (const f of items) {
    if (f.year === null) continue;
    if (!by.has(f.year)) by.set(f.year, []);
    by.get(f.year)!.push(f);
  }
  if (by.size === 0) return [];
  const years = [...by.keys()];
  const min = Math.min(...years);
  const max = Math.max(...years);
  const out: Bar[] = [];
  for (let y = min; y <= max; y++) {
    const list = by.get(y) ?? [];
    const cats = new Map<string, number>();
    let amount = 0;
    let marches = 0;
    for (const f of list) {
      amount += f.amount;
      if (f.source === "marches" || f.source === "annonces") marches += f.amount;
      cats.set(f.category, (cats.get(f.category) ?? 0) + f.amount);
    }
    const top = CATEGORY_KEYS.filter((k) => cats.has(k))
      .map((k) => ({ label: CATEGORIES[k].label, amount: cats.get(k)! }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);
    out.push({ year: y, amount, count: list.length, marches, top });
  }
  return out;
}

export function Timeline({ items, yearFrom, yearTo, onRange }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(() => {
    const saved = localStorage.getItem(STORAGE);
    return saved === null ? window.innerWidth > 760 : saved === "1";
  });
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState<Bar | null>(null);
  const bars = useMemo(() => barsOf(items), [items]);
  const max = Math.max(1, ...bars.map((b) => b.amount));
  const onRangeRef = useRef(onRange);
  onRangeRef.current = onRange;

  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, [open]);

  useEffect(() => localStorage.setItem(STORAGE, open ? "1" : "0"), [open]);

  useEffect(() => {
    if (!playing || bars.length === 0) return;
    let i = 0;
    onRangeRef.current(null, bars[0].year);
    const id = window.setInterval(() => {
      i++;
      if (i >= bars.length) {
        setPlaying(false);
        onRangeRef.current(null, null);
        return;
      }
      onRangeRef.current(null, bars[i].year);
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [playing, bars]);

  if (bars.length < 2) return null;

  const inRange = (y: number) => (yearFrom === null || y >= yearFrom) && (yearTo === null || y <= yearTo);
  const filtered = yearFrom !== null || yearTo !== null;
  const shownBars = bars.filter((b) => inRange(b.year));
  const shownTotal = shownBars.reduce((s, b) => s + b.amount, 0);
  const shownCount = shownBars.reduce((s, b) => s + b.count, 0);
  const label = (y: number) => (bars.length > 12 && y % 2 !== bars[bars.length - 1].year % 2 ? "" : String(y));

  if (!open) {
    return (
      <div className="tl-mini" ref={ref}>
        <button type="button" onClick={() => setOpen(true)}>Frise des années</button>
      </div>
    );
  }

  const tip = hover ?? null;
  const pick = (y: number) => {
    setPlaying(false);
    if (yearFrom === y && yearTo === y) onRange(null, null);
    else onRange(y, y);
  };

  return (
    <div className="tl" ref={ref} role="group" aria-label="Frise des montants par année">
      <div className="tl-head">
        <button type="button" className="tl-play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Arrêter la lecture" : "Lire année après année"} title={playing ? "Arrêter" : "Lire année après année"}>
          {playing ? (
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>
          )}
        </button>
        <span className="tl-title">
          {tip ? (
            <>
              <b>{tip.year}</b> {euros(tip.amount)}, {plural(tip.count, "financement", "financements")}
            </>
          ) : filtered ? (
            <>
              <b>{yearFrom === null ? `Jusqu'à ${yearTo}` : yearFrom === yearTo ? yearFrom : `${yearFrom} à ${yearTo}`}</b> {euros(shownTotal)}, {plural(shownCount, "financement", "financements")}
            </>
          ) : (
            <>Montants par année de décision ou de signature</>
          )}
        </span>
        {filtered && !playing && (
          <button type="button" className="tl-reset" onClick={() => onRange(null, null)}>Toutes les années</button>
        )}
        <button type="button" className="tl-x" onClick={() => setOpen(false)} aria-label="Réduire la frise">×</button>
      </div>
      <div className="tl-bars" onMouseLeave={() => setHover(null)}>
        {bars.map((b) => (
          <button
            type="button"
            key={b.year}
            className={"tl-bar" + (inRange(b.year) ? "" : " off")}
            onMouseEnter={() => setHover(b)}
            onFocus={() => setHover(b)}
            onBlur={() => setHover(null)}
            onClick={() => pick(b.year)}
            aria-label={`${b.year} : ${euros(b.amount)}, ${plural(b.count, "financement", "financements")}`}
            aria-pressed={yearFrom === b.year && yearTo === b.year}
          >
            <span className="tl-col">
              <i style={{ height: `${b.amount > 0 ? Math.max(3, (b.amount / max) * 100) : 0}%` }} />
            </span>
            <span className="tl-year">{label(b.year)}</span>
          </button>
        ))}
      </div>
      <div className="tl-detail">
        {tip ? (
          tip.amount > 0 ? (
            <>
              <span>Marchés {euros(tip.marches)}, aides {euros(tip.amount - tip.marches)}</span>
              {tip.top.map((t) => (
                <span key={t.label}>{t.label} {euros(t.amount)}</span>
              ))}
            </>
          ) : (
            <span>Aucun financement publié cette année</span>
          )
        ) : (
          <span>{playing ? "Lecture année après année : la carte se remplit au fil du temps." : "Survole une année pour le détail, clique pour ne garder qu'elle."}</span>
        )}
      </div>
    </div>
  );
}
