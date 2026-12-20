import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CategoryKey, Funding, LatLng, SourceKey } from "./types";
import type { Place } from "./api/places";
import type { ZoneMode } from "./api/territory";
import { useTerritory, type Anchor } from "./hooks/useTerritory";
import { useFundings } from "./hooks/useFundings";
import { useDebounced } from "./hooks/useDebounced";
import { communeTotals, nearestCommune, totalsOf } from "./lib/aggregate";
import { matcher } from "./lib/search";
import { bboxOf } from "./lib/geometry";
import { decodeShare, encodeShare, type Basemap, type View } from "./lib/urlState";
import { MapView, type MapBounds } from "./components/MapView";
import { Sidebar, type FilterState, type SortKey } from "./components/Sidebar";
import { MapTools, type MapTool } from "./components/MapTools";
import { MeasureLayer } from "./components/MeasureLayer";
import { InspectLayer } from "./components/InspectLayer";
import { LayersDrawer } from "./components/LayersDrawer";
import type { Panel } from "./components/Sidebar";
import { Timeline } from "./components/Timeline";
import type { MapPeriod } from "./components/BudgetPanel";
import { Lexicon } from "./components/Lexicon";
import { GlossaryTip } from "./components/GlossaryTip";
import { useChoropleth } from "./hooks/useChoropleth";
import { INDICATORS } from "./lib/budgetDefs";
import { loadMonde, type Monde } from "./api/monde";

const TrendsPanel = lazy(() => import("./components/TrendsPanel").then((m) => ({ default: m.TrendsPanel })));
const WorldPanel = lazy(() => import("./components/WorldPanel"));
const BudgetPanel = lazy(() => import("./components/BudgetPanel").then((m) => ({ default: m.BudgetPanel })));

const initial = decodeShare(window.location.hash);
const IDLE_MESSAGE = "Cherche ta ville ou ton adresse, ou fais un clic droit sur la carte.";

export default function App() {
  const [anchor, setAnchor] = useState<Anchor | null>(initial.anchor);
  const [mode, setMode] = useState<ZoneMode>(initial.mode);
  const [radiusKm, setRadiusKm] = useState(initial.radiusKm);
  const [basemap, setBasemap] = useState<Basemap>(initial.basemap);
  const [light, setLight] = useState(true);
  const [cadastre, setCadastre] = useState(false);
  const [view, setView] = useState<View>(initial.view);
  const [sort, setSort] = useState<SortKey>("amount");
  const [filters, setFilterState] = useState<FilterState>({
    hiddenCategories: new Set(initial.hiddenCategories),
    hiddenSources: new Set(initial.hiddenSources),
    query: initial.query,
    yearFrom: null,
    yearTo: null,
    minAmount: 0,
    nature: "all",
    commune: null,
  });
  const [selected, setSelected] = useState<Funding | null>(null);
  const [tool, setTool] = useState<MapTool>("pan");
  const [layersOpen, setLayersOpen] = useState(false);
  const [fundingsHidden, setFundingsHidden] = useState(false);
  const [message, setMessage] = useState(IDLE_MESSAGE);
  const [focus, setFocus] = useState<{ bounds: MapBounds; key: number } | null>(null);
  const [flyTo, setFlyTo] = useState<{ pos: LatLng; key: number } | null>(null);
  const counter = useRef(0);
  const [panel, setPanel] = useState<Panel>("projets");
  const [lexFocus, setLexFocus] = useState<{ id: string; n: number } | null>(null);
  const [budgetCode, setBudgetCode] = useState<string | null>(null);
  const [budgetYear, setBudgetYear] = useState<number | null>(null);
  const [budgetYears, setBudgetYears] = useState<number[]>([]);
  const [indicator, setIndicator] = useState(INDICATORS[0].agg);
  const [period, setPeriod] = useState<MapPeriod>("year");

  const zone = useTerritory(anchor, mode, radiusKm);
  const { territory } = zone;
  const { items, status, loading } = useFundings(territory);

  useEffect(() => {
    setSelected(null);
    setFilterState((f) => ({ ...f, commune: null }));
    setBudgetCode(null);
  }, [territory]);

  const onFilters = useCallback((patch: Partial<FilterState>) => setFilterState((f) => ({ ...f, ...patch })), []);
  const toggleIn = <K,>(set: Set<K>, k: K) => {
    const next = new Set(set);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    return next;
  };
  const onToggleCategory = (k: CategoryKey) => setFilterState((f) => ({ ...f, hiddenCategories: toggleIn(f.hiddenCategories, k) }));
  const onToggleSource = (k: SourceKey) => setFilterState((f) => ({ ...f, hiddenSources: toggleIn(f.hiddenSources, k) }));

  const communeOf = useMemo(() => {
    const out = new Map<string, string>();
    if (!territory) return out;
    for (const f of items) {
      const code = f.communeCode ?? nearestCommune(territory.communes, f.position)?.code;
      if (code) out.set(f.id, code);
    }
    return out;
  }, [items, territory]);

  const query = useDebounced(filters.query, 200);
  const match = useMemo(() => matcher(query), [query]);

  const undated = useMemo(
    () =>
      items.filter(
        (f) =>
          f.amount >= filters.minAmount &&
          (filters.nature === "all" || (filters.nature === "operating") === !!f.operating) &&
          (!match || match(f)) &&
          (!filters.commune || communeOf.get(f.id) === filters.commune.code),
      ),
    [items, filters.minAmount, filters.nature, filters.commune, match, communeOf],
  );
  const base = useMemo(
    () =>
      undated.filter(
        (f) => (filters.yearFrom === null || (f.year !== null && f.year >= filters.yearFrom)) && (filters.yearTo === null || (f.year !== null && f.year <= filters.yearTo)),
      ),
    [undated, filters.yearFrom, filters.yearTo],
  );
  const timelineItems = useMemo(
    () => undated.filter((f) => !filters.hiddenSources.has(f.source) && !filters.hiddenCategories.has(f.category)),
    [undated, filters.hiddenSources, filters.hiddenCategories],
  );
  const categoryTotals = useMemo(() => totalsOf(base.filter((f) => !filters.hiddenSources.has(f.source))), [base, filters.hiddenSources]);
  const sourceTotals = useMemo(() => totalsOf(base.filter((f) => !filters.hiddenCategories.has(f.category))), [base, filters.hiddenCategories]);
  const shown = useMemo(
    () => base.filter((f) => !filters.hiddenSources.has(f.source) && !filters.hiddenCategories.has(f.category)),
    [base, filters.hiddenSources, filters.hiddenCategories],
  );
  const totals = useMemo(() => totalsOf(shown), [shown]);
  const visible = useMemo(
    () => [...shown].sort(sort === "amount" ? (a, b) => b.amount - a.amount : (a, b) => (b.date ?? String(b.year ?? "")).localeCompare(a.date ?? String(a.year ?? ""))),
    [shown, sort],
  );
  const communes = useMemo(() => (view === "communes" && territory ? communeTotals(shown, territory.communes) : null), [view, territory, shown]);
  const years = useMemo(() => Array.from(new Set(items.map((f) => f.year).filter((y): y is number => y !== null))).sort((a, b) => a - b), [items]);

  useEffect(() => {
    if (selected && !shown.includes(selected)) setSelected(null);
  }, [shown, selected]);

  const shareHash = encodeShare({
    anchor,
    mode,
    radiusKm,
    basemap,
    view,
    hiddenCategories: [...filters.hiddenCategories],
    hiddenSources: [...filters.hiddenSources],
    query: filters.query.trim(),
  });
  useEffect(() => {
    window.history.replaceState(null, "", shareHash ? `#${shareHash}` : window.location.pathname);
  }, [shareHash]);

  const goTo = useCallback((pos: LatLng, label: string) => setAnchor({ pos, label }), []);
  const onPickPoint = useCallback((pos: LatLng) => goTo(pos, "Point choisi"), [goTo]);

  function locate() {
    if (!navigator.geolocation) return setMessage("Géolocalisation non disponible dans ce navigateur.");
    setMessage("Localisation…");
    navigator.geolocation.getCurrentPosition(
      (p) => goTo({ lat: p.coords.latitude, lng: p.coords.longitude }, "Ma position"),
      () => setMessage("Position refusée : cherche une ville ou une adresse."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function selectFromList(f: Funding) {
    setSelected(f);
    setFundingsHidden(false);
    setFlyTo({ pos: f.position, key: ++counter.current });
  }

  const recenter = territory
    ? () => {
        const b = bboxOf(territory.shape);
        setFocus({ bounds: [[b.minLat, b.minLng], [b.maxLat, b.maxLng]], key: ++counter.current });
      }
    : null;

  const toggleFundings = () => setFundingsHidden((h) => !h);
  const closeInspect = useCallback(() => setTool("pan"), []);

  const budgetCommune = territory ? budgetCode ?? territory.center : null;
  const mapYear = period === "cumul" ? "cumul" : budgetYear ?? (budgetYears.length ? budgetYears[budgetYears.length - 1] : null);
  const choro = useChoropleth(territory, panel === "budget", indicator, mapYear);
  const choropleth =
    panel === "budget" && territory && budgetCommune
      ? {
          outlines: choro.outlines,
          values: choro.values,
          label: INDICATORS.find((i) => i.agg === indicator)?.label ?? indicator,
          period: mapYear === "cumul" ? `cumul ${budgetYears[0] ?? ""} à ${budgetYears[budgetYears.length - 1] ?? ""}` : `en ${mapYear ?? ""}`,
          selected: budgetCommune,
          loading: choro.loading,
          names: choro.names,
        }
      : null;

  const [monde, setMonde] = useState<Monde | null>(null);
  const [mondeError, setMondeError] = useState<string | null>(null);
  const [worldCountry, setWorldCountry] = useState<string | null>(null);
  useEffect(() => {
    if (panel !== "monde" || monde) return;
    loadMonde()
      .then(setMonde)
      .catch((e: unknown) => setMondeError(e instanceof Error ? e.message : String(e)));
  }, [panel, monde]);
  const world = panel === "monde" && monde ? { countries: monde.countries, totals: monde.totals, selected: worldCountry } : null;

  const lastPanel = useRef<Panel>("projets");
  const toggleWorld = useCallback(() => {
    setPanel((cur) => {
      if (cur === "monde") return lastPanel.current;
      lastPanel.current = cur;
      return "monde";
    });
  }, []);

  const showOnMap = (q: string) => {
    onFilters({ query: q });
    setPanel("projets");
  };
  const selectFromPanel = (f: Funding) => {
    setPanel("projets");
    selectFromList(f);
  };

  const alt =
    panel === "monde" ? (
      <WorldPanel data={monde} error={mondeError} country={worldCountry} onCountry={setWorldCountry} onClose={toggleWorld} />
    ) : panel === "lexique" ? (
      <Lexicon focus={lexFocus ? `${lexFocus.id}` : null} key={lexFocus?.n ?? 0} />
    ) : panel === "tendances" && territory ? (
      <TrendsPanel items={timelineItems} onQuery={showOnMap} onSelect={selectFromPanel} />
    ) : panel === "budget" && territory && budgetCommune ? (
      <BudgetPanel
        communes={territory.communes}
        code={budgetCommune}
        onCode={setBudgetCode}
        year={budgetYear}
        onYear={setBudgetYear}
        onYears={setBudgetYears}
        indicator={indicator}
        onIndicator={setIndicator}
        period={period}
        onPeriod={setPeriod}
      />
    ) : null;

  return (
    <div className="app">
      <Sidebar
        panel={panel}
        onPanel={setPanel}
        alt={<Suspense fallback={<p className="note">Chargement…</p>}>{alt}</Suspense>}
        onPlace={(p: Place) => goTo(p.position, p.name)}
        onLocate={locate}
        mode={mode}
        onMode={setMode}
        radiusKm={radiusKm}
        onRadius={setRadiusKm}
        territory={territory}
        zoneLoading={zone.loading}
        zoneError={zone.error}
        message={message}
        status={status}
        totals={totals}
        categoryTotals={categoryTotals}
        sourceTotals={sourceTotals}
        years={years}
        filters={filters}
        onFilters={onFilters}
        onToggleCategory={onToggleCategory}
        onToggleSource={onToggleSource}
        sort={sort}
        onSort={setSort}
        visible={visible}
        onSelect={selectFromList}
        selectedId={selected?.id ?? null}
      />
      <MapView
        territory={territory}
        anchor={anchor}
        items={shown}
        communes={communes}
        hidden={fundingsHidden}
        loading={loading}
        total={totals.amount}
        basemap={basemap}
        light={light}
        cadastre={cadastre}
        selected={panel === "projets" ? selected : null}
        focus={focus}
        flyTo={flyTo}
        onSelect={setSelected}
        onClose={(f) => setSelected((cur) => (cur?.id === f.id ? null : cur))}
        onCommune={(code) => {
          const c = territory?.communes.find((x) => x.code === code);
          if (c) onFilters({ commune: { code: c.code, nom: c.nom } });
        }}
        onPickPoint={onPickPoint}
        choropleth={choropleth}
        world={world}
        onWorldPick={setWorldCountry}
        onChoroPick={(code) => territory?.communes.some((c) => c.code === code) && setBudgetCode(code)}
        overlay={
          <>
            <MapTools
              tool={tool}
              onTool={setTool}
              layersOpen={layersOpen}
              onLayers={() => setLayersOpen((o) => !o)}
              fundingsHidden={fundingsHidden}
              onToggleFundings={toggleFundings}
              onRecenter={recenter}
              world={panel === "monde"}
              onWorld={toggleWorld}
            />
            <LayersDrawer
              open={layersOpen}
              onClose={() => setLayersOpen(false)}
              basemap={basemap}
              onBasemap={setBasemap}
              light={light}
              onLight={setLight}
              cadastre={cadastre}
              onCadastre={setCadastre}
              view={view}
              onView={setView}
            />
            {territory && panel === "projets" && !loading && tool === "pan" && (
              <Timeline items={timelineItems} yearFrom={filters.yearFrom} yearTo={filters.yearTo} onRange={(yearFrom, yearTo) => onFilters({ yearFrom, yearTo })} />
            )}
            {tool === "inspect" && (
              <InspectLayer
                items={items}
                onClose={closeInspect}
                onPick={(f) => {
                  setTool("pan");
                  setFilterState((cur) => ({ ...cur, query: "", commune: null, yearFrom: null, yearTo: null, minAmount: 0, nature: "all", hiddenCategories: new Set(), hiddenSources: new Set() }));
                  setPanel("projets");
                  selectFromList(f);
                }}
              />
            )}
            {(tool === "distance" || tool === "area") && <MeasureLayer kind={tool} items={shown} fundingsHidden={fundingsHidden} onToggleFundings={toggleFundings} />}
          </>
        }
      />
      <GlossaryTip
        onOpenLexicon={(id) => {
          setLexFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));
          setPanel("lexique");
        }}
      />
    </div>
  );
}
