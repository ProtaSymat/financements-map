import { useEffect, useMemo, useRef, useState } from "react";
import { TERMS, TERM_GROUPS, type TermGroup } from "../lib/glossary";
import { fold } from "../lib/format";
import { Glossed } from "./Glossed";

const FLOW = [
  "Tu paies des impôts nationaux (TVA, impôt sur le revenu, taxes sur l'énergie…) et des impôts locaux (taxe foncière, taxe d'habitation sur les résidences secondaires).",
  "L'État garde une partie de ses recettes et en reverse aux collectivités : des dotations chaque année, et des subventions pour des projets précis (Fonds vert, DETR, DSIL).",
  "Chaque collectivité vote son budget : la commune, l'intercommunalité, le Département et la Région. Il y a le fonctionnement (salaires, énergie, entretien) et l'investissement (construire, rénover).",
  "Pour construire ou acheter, elles passent des marchés publics avec des entreprises. Au-delà de 40 000 € HT, ces marchés sont publiés en données ouvertes.",
  "L'Union européenne, financée en grande partie par les États membres dont la France, cofinance aussi des projets avec le FEDER, le FSE+ ou le FEADER.",
];

const GROUP_ORDER: TermGroup[] = ["acteurs", "argent", "achats", "fonds", "projets", "codes"];

export function Lexicon({ focus }: { focus: string | null }) {
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focus) return;
    setQuery("");
    const id = window.setTimeout(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-term="${focus}"]`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.classList.add("flash");
      window.setTimeout(() => el?.classList.remove("flash"), 1600);
    }, 60);
    return () => window.clearTimeout(id);
  }, [focus]);

  const q = fold(query.trim());
  const groups = useMemo(
    () =>
      GROUP_ORDER.map((g) => ({
        group: g,
        terms: TERMS.filter((t) => t.group === g && (!q || fold(`${t.label} ${t.full ?? ""} ${t.plain}`).includes(q))).sort((a, b) => a.label.localeCompare(b.label, "fr")),
      })).filter((g) => g.terms.length > 0),
    [q],
  );

  return (
    <div className="lexicon" ref={listRef}>
      <details className="flow" open={!focus}>
        <summary>Comment circule l'argent public</summary>
        <ol>
          {FLOW.map((line, i) => (
            <li key={i}>
              <Glossed text={line} />
            </li>
          ))}
        </ol>
      </details>
      <input type="text" value={query} placeholder="Chercher un mot ou un sigle : EPCI, accord-cadre…" aria-label="Chercher dans le lexique" onChange={(e) => setQuery(e.target.value)} />
      {groups.length === 0 && <p className="note">Aucun terme ne correspond.</p>}
      {groups.map(({ group, terms }) => (
        <section key={group} className="sec lex-group">
          <h4>{TERM_GROUPS[group]}</h4>
          <dl>
            {terms.map((t) => (
              <div key={t.id} className="lex-term" data-term={t.id}>
                <dt>
                  {t.label}
                  {t.full && <span>{t.full}</span>}
                </dt>
                <dd>{t.plain}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
