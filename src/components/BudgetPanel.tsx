import { useEffect, useMemo, useRef, useState } from "react";
import type { Commune } from "../types";
import { BUDGET_PAGE, loadCommuneBudget, loadLevels, loadPeers, type CommuneBudget, type Level } from "../api/budget";
import { INCOME, INDICATORS, PEERS, SPENDING, TRANCHES, compare } from "../lib/budgetDefs";
import { euros, fmt } from "../lib/format";
import { Glossed } from "./Glossed";

export type MapPeriod = "year" | "cumul";

interface Props {
  communes: Commune[];
  code: string;
  onCode: (code: string) => void;
  year: number | null;
  onYear: (y: number | null) => void;
  onYears: (years: number[]) => void;
  indicator: string;
  onIndicator: (agg: string) => void;
  period: MapPeriod;
  onPeriod: (p: MapPeriod) => void;
}

const LEVEL_LABEL: Record<Level["key"], string> = {
  commune: "Commune",
  epci: "Intercommunalité",
  departement: "Département",
  region: "Région",
};

const perHab = (v: number) => `${fmt(Math.round(v))} €`;

function Rows({ rows, line }: { rows: [string, string][]; line: (agg: string) => { amount: number; perHab: number } | undefined }) {
  const values = rows.map(([agg, label]) => ({ agg, label, v: line(agg) })).filter((r) => r.v && r.v.amount > 0);
  const total = values.reduce((s, r) => s + r.v!.amount, 0);
  const max = Math.max(1, ...values.map((r) => r.v!.amount));
  return (
    <ul className="bud-rows">
      {values.map((r) => (
        <li key={r.agg}>
          <div className="bud-row-head">
            <span className="bud-label">
              <Glossed text={r.label} />
            </span>
            <b>{euros(r.v!.amount)}</b>
          </div>
          <div className="bud-track">
            <i style={{ width: `${(r.v!.amount / max) * 100}%` }} />
          </div>
          <div className="bud-sub">
            {perHab(r.v!.perHab)} par habitant, {Math.round((r.v!.amount / total) * 100)} % du total
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BudgetPanel(p: Props) {
  const commune = p.communes.find((c) => c.code === p.code) ?? p.communes[0];
  const [budget, setBudget] = useState<CommuneBudget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<Level[] | null>(null);
  const [peers, setPeers] = useState<Map<string, number> | null>(null);
  const [hoverYear, setHoverYear] = useState<number | null>(null);
  const onYearsRef = useRef(p.onYears);
  onYearsRef.current = p.onYears;

  useEffect(() => {
    let alive = true;
    setBudget(null);
    setError(null);
    loadCommuneBudget(commune.code)
      .then((b) => {
        if (!alive) return;
        if (b.years.length === 0) setError("Aucun compte publié pour cette commune.");
        setBudget(b);
        onYearsRef.current(b.years);
      })
      .catch(() => alive && setError("Les comptes sont indisponibles pour l'instant."));
    return () => {
      alive = false;
    };
  }, [commune.code]);

  const year = budget && budget.years.length > 0 ? (p.year !== null && budget.years.includes(p.year) ? p.year : budget.years[budget.years.length - 1]) : null;

  useEffect(() => {
    if (!budget || year === null) return;
    let alive = true;
    setLevels(null);
    setPeers(null);
    loadLevels(commune, budget, year).then((l) => alive && setLevels(l)).catch(() => alive && setLevels([]));
    if (budget.tranche) loadPeers(budget.tranche, year, PEERS.map(([a]) => a)).then((m) => alive && setPeers(m)).catch(() => alive && setPeers(new Map()));
    return () => {
      alive = false;
    };
  }, [budget, year, commune]);

  const line = (agg: string) => (year !== null ? budget?.byYear.get(year)?.get(agg) : undefined);
  const equipment = useMemo(() => (budget ? budget.years.map((y) => ({ year: y, v: budget.byYear.get(y)?.get("Dépenses d'équipement")?.amount ?? 0 })) : []), [budget]);
  const maxEquip = Math.max(1, ...equipment.map((e) => e.v));
  const shownEquip = equipment.find((e) => e.year === (hoverYear ?? year));
  const maxLevel = Math.max(1, ...(levels ?? []).map((l) => l.total ?? 0));
  const population = year !== null ? budget?.population.get(year) : undefined;

  return (
    <div className="budget">
      <div className="bud-controls">
        {p.communes.length > 1 && (
          <select value={commune.code} onChange={(e) => p.onCode(e.target.value)} aria-label="Commune">
            {[...p.communes].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((c) => (
              <option key={c.code} value={c.code}>{c.nom}</option>
            ))}
          </select>
        )}
        {budget && budget.years.length > 0 && (
          <select value={year ?? ""} onChange={(e) => p.onYear(parseInt(e.target.value, 10))} aria-label="Année">
            {[...budget.years].reverse().map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        )}
      </div>

      {!budget && !error && <p className="note">Chargement des comptes de {commune.nom}…</p>}
      {error && <p className="note">{error}</p>}

      {budget && year !== null && line("Dépenses totales") && (
        <>
          <div className="bud-hero">
            <span>En {year}, {commune.nom} a dépensé</span>
            <b>{euros(line("Dépenses totales")!.amount)}</b>
            <span>
              soit {perHab(line("Dépenses totales")!.perHab)} par habitant{population ? `, pour ${fmt(population)} habitants` : ""}.
            </span>
          </div>

          <section className="sec">
            <h4>Qui dépense pour un habitant</h4>
            {!levels && <p className="note">Chargement…</p>}
            {levels && (
              <ul className="bud-rows">
                {levels.map((l) => (
                  <li key={l.key}>
                    <div className="bud-row-head">
                      <span className="bud-label">
                        <Glossed text={LEVEL_LABEL[l.key]} /> <em>{l.name}</em>
                      </span>
                      <b>{l.total !== null ? perHab(l.total) : "?"}</b>
                    </div>
                    <div className="bud-track">
                      <i style={{ width: `${((l.total ?? 0) / maxLevel) * 100}%` }} />
                    </div>
                    {l.equipment !== null && <div className="bud-sub">dont {perHab(l.equipment)} d'investissement</div>}
                  </li>
                ))}
              </ul>
            )}
            <p className="note">
              <Glossed text={`Dépenses par habitant de chaque échelon en ${year}. Une partie se recoupe : l'intercommunalité reverse de l'argent aux communes, et le Département ou la Région financent des projets communaux.`} />
            </p>
          </section>

          <section className="sec">
            <h4>D'où vient l'argent de la commune</h4>
            <Rows rows={INCOME} line={line} />
          </section>

          <section className="sec">
            <h4>Où il va</h4>
            <Rows rows={SPENDING} line={line} />
          </section>

          <section className="sec">
            <h4>Investissements année par année</h4>
            <div className="bud-chart-head">
              {shownEquip && (
                <>
                  <b>{shownEquip.year}</b> {euros(shownEquip.v)}
                </>
              )}
            </div>
            <div className="bud-chart" onMouseLeave={() => setHoverYear(null)}>
              {equipment.map((e) => (
                <button
                  type="button"
                  key={e.year}
                  className={"tl-bar" + (e.year === year ? " sel" : "")}
                  onMouseEnter={() => setHoverYear(e.year)}
                  onFocus={() => setHoverYear(e.year)}
                  onBlur={() => setHoverYear(null)}
                  onClick={() => p.onYear(e.year)}
                  aria-label={`${e.year} : ${euros(e.v)} d'investissements`}
                >
                  <span className="tl-col">
                    <i style={{ height: `${e.v > 0 ? Math.max(3, (e.v / maxEquip) * 100) : 0}%` }} />
                  </span>
                  <span className="tl-year">{String(e.year).slice(2)}</span>
                </button>
              ))}
            </div>
            <p className="note">Dépenses d'équipement : construire, rénover, refaire la voirie, acheter du matériel. Clique sur une année pour la détailler.</p>
          </section>

          {budget.tranche && (
            <section className="sec">
              <h4>Comparé aux communes de {TRANCHES[budget.tranche] ?? "même taille"}</h4>
              {!peers && <p className="note">Calcul de la moyenne…</p>}
              {peers && (
                <ul className="bud-peers">
                  {PEERS.map(([agg, label]) => {
                    const v = line(agg);
                    const avg = peers.get(agg);
                    if (!v || avg === undefined) return null;
                    return (
                      <li key={agg}>
                        <span>{label}</span>
                        <b>{perHab(v.perHab)}</b>
                        <em>
                          moyenne {perHab(avg)}, {compare(v.perHab, avg)}
                        </em>
                      </li>
                    );
                  })}
                </ul>
              )}
              {peers && (line("Dépenses totales")?.perHab ?? 0) > 3 * (peers.get("Dépenses totales") ?? Infinity) && (
                <p className="note">
                  Écart très fort : c'est fréquent pour une commune touristique ou une station. Elle entretient des équipements pour les visiteurs, mais le calcul par habitant ne compte que les résidents.
                </p>
              )}
            </section>
          )}

          <section className="sec">
            <h4>Colorer la carte</h4>
            <div className="bud-map">
              <select value={p.indicator} onChange={(e) => p.onIndicator(e.target.value)} aria-label="Indicateur de la carte">
                {INDICATORS.map((i) => (
                  <option key={i.agg} value={i.agg}>{i.label}</option>
                ))}
              </select>
              <div className="seg">
                <button type="button" className={p.period === "year" ? "on" : ""} onClick={() => p.onPeriod("year")}>En {year}</button>
                <button type="button" className={p.period === "cumul" ? "on" : ""} onClick={() => p.onPeriod("cumul")}>Cumul depuis {budget.years[0]}</button>
              </div>
            </div>
            <p className="note">Chaque commune de la zone est colorée selon le montant par habitant. Clique sur une commune pour voir son budget.</p>
          </section>

          <p className="note">
            <Glossed text="Source : comptes des communes publiés par l'OFGL, à partir des données de la DGFiP. Budget principal seulement : les budgets annexes (eau, assainissement, transports…) ne sont pas comptés." />{" "}
            <a href={BUDGET_PAGE} target="_blank" rel="noreferrer">Jeu de données</a>
          </p>
        </>
      )}
    </div>
  );
}
