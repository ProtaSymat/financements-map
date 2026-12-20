import { useMemo } from "react";
import type { Funding } from "../types";
import { CATEGORIES } from "../lib/categories";
import { euros, plural, amountText } from "../lib/format";
import { shift, trendsOf, type Series } from "../lib/trends";
import { CategoryBadge } from "./CategoryBadge";
import { Glossed } from "./Glossed";

interface Props {
  items: Funding[];
  onQuery: (q: string) => void;
  onSelect: (f: Funding) => void;
}

const pct = (v: number) => `${Math.round(v * 100)} %`;

function Spark({ s, color, recentFrom }: { s: Series; color: string; recentFrom: number }) {
  const max = Math.max(1, ...s.amounts);
  return (
    <span className="spark" aria-hidden="true">
      {s.years.map((y, i) => (
        <span key={y} className={"spark-col" + (y >= recentFrom ? " recent" : "")} title={`${y} : ${euros(s.amounts[i])}, ${plural(s.counts[i], "financement", "financements")}`}>
          <i style={{ height: `${s.amounts[i] > 0 ? Math.max(8, (s.amounts[i] / max) * 100) : 0}%`, background: color }} />
        </span>
      ))}
    </span>
  );
}

export function TrendsPanel({ items, onQuery, onSelect }: Props) {
  const t = useMemo(() => trendsOf(items), [items]);
  if (!t) return <p className="note">Pas encore de financements datés dans cette zone.</p>;
  const ups = t.categories.filter((c) => shift(c) === "up").sort((a, b) => b.recentShare - b.earlierShare - (a.recentShare - a.earlierShare));
  const downs = t.categories.filter((c) => shift(c) === "down");
  const before = `${t.years[0]} à ${t.recentFrom - 1}`;
  const recent = `depuis ${t.recentFrom}`;
  const hasEarlier = t.recentFrom > t.years[0];

  return (
    <div className="trends">
      <section className="sec">
        <h4>Ce qui ressort</h4>
        <ul className="tr-points">
          {hasEarlier &&
            ups.slice(0, 3).map((c) => (
              <li key={c.category}>
                <span className="tr-mark up" aria-hidden="true">↑</span>
                <span>
                <b>{CATEGORIES[c.category].label}</b> prend plus de place : {pct(c.recentShare)} des montants {recent}, contre {pct(c.earlierShare)} de {before}.
                </span>
              </li>
            ))}
          {hasEarlier &&
            downs.slice(0, 2).map((c) => (
              <li key={c.category}>
                <span className="tr-mark down" aria-hidden="true">↓</span>
                <span>
                <b>{CATEGORIES[c.category].label}</b> recule : {pct(c.recentShare)} des montants {recent}, contre {pct(c.earlierShare)} de {before}.
                </span>
              </li>
            ))}
          {t.themes.slice(0, 3).map((th) => (
            <li key={th.theme.id}>
              <span className="tr-mark" aria-hidden="true">•</span>
              <span>
              <b>{th.theme.label}</b> : {plural(th.count, "projet", "projets")} pour {euros(th.total)}
              {th.total > 0 && th.recentAmount > 0 ? `, dont ${pct(th.recentAmount / th.total)} ${recent}` : ""}.
              </span>
            </li>
          ))}
          {ups.length + downs.length + t.themes.length === 0 && <li><span className="tr-mark" aria-hidden="true">•</span><span>Pas de changement net de priorité dans les données disponibles.</span></li>}
        </ul>
        <p className="note">
          Les sources ne couvrent pas toutes les mêmes années : marchés publics depuis 2019, ADEME depuis 2021, Fonds vert depuis 2023. On compare donc la part de chaque thème dans le total, plutôt que les montants bruts.
        </p>
      </section>

      <section className="sec">
        <h4>Signaux sur le territoire</h4>
        {t.themes.length === 0 && <p className="note">Aucun projet lié aux risques naturels, à l'eau, à la chaleur, à l'énergie ou aux soins dans cette zone.</p>}
        {t.themes.map((th) => (
          <article key={th.theme.id} className="tr-theme">
            <div className="tr-theme-head">
              <h5>{th.theme.label}</h5>
              <span>{euros(th.total)}</span>
            </div>
            <Spark s={th.series} color="#0f766e" recentFrom={t.recentFrom} />
            <p>
              <Glossed text={th.theme.meaning} />
            </p>
            <p className="tr-meta">
              {plural(th.count, "projet", "projets")}, le premier en {th.first}.
            </p>
            <ul className="tr-top">
              {th.top.map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => onSelect(f)}>
                    <span>{f.title}</span>
                    <b>{amountText(f)}</b>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="tr-show" onClick={() => onQuery(th.theme.query)}>Voir ces projets sur la carte</button>
          </article>
        ))}
      </section>

      <section className="sec">
        <h4>Évolution par catégorie</h4>
        <ul className="tr-cats">
          {t.categories.map((c) => {
            const s = shift(c);
            return (
              <li key={c.category}>
                <CategoryBadge category={c.category} size={18} />
                <span className="tr-cat-name">{CATEGORIES[c.category].label}</span>
                <Spark s={c.series} color={CATEGORIES[c.category].color} recentFrom={t.recentFrom} />
                <span className={"tr-shift " + s}>{hasEarlier ? `${pct(c.earlierShare)} → ${pct(c.recentShare)}` : pct(c.recentShare)}</span>
              </li>
            );
          })}
        </ul>
        <p className="note">
          Barres de {t.years[0]} à {t.years[t.years.length - 1]}, les plus foncées depuis {t.recentFrom}. À droite, la part de la catégorie dans le total avant puis depuis {t.recentFrom}.
        </p>
      </section>

      {t.ongoing.length > 0 && (
        <section className="sec">
          <h4>Projets européens encore en cours</h4>
          <ul className="tr-top">
            {t.ongoing.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => onSelect(f)}>
                  <span>{f.title}</span>
                  <b>jusqu'en {f.endYear}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {t.latest.length > 0 && (
        <section className="sec">
          <h4>Les dernières décisions</h4>
          <ul className="tr-top">
            {t.latest.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => onSelect(f)}>
                  <span>{f.title}</span>
                  <b>{amountText(f)}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
