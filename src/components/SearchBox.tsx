import { useEffect, useRef, useState } from "react";
import { searchPlaces, type Place } from "../api/places";
import { useDebounced } from "../hooks/useDebounced";

interface Props {
  onPlace: (p: Place) => void;
  onLocate: () => void;
}

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const LocateIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </svg>
);

const PinIcon = ({ kind }: { kind: Place["kind"] }) =>
  kind === "commune" ? (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21h18" />
      <path d="M5 21V10l7-5 7 5v11" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  );

export function SearchBox({ onPlace, onLocate }: Props) {
  const [text, setText] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const query = useDebounced(text.trim(), 220);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    setBusy(true);
    setError(false);
    searchPlaces(query)
      .then((r) => {
        if (!alive) return;
        setResults(r);
        setActive(0);
      })
      .catch(() => alive && setError(true))
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, [query]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const pick = (p: Place) => {
    onPlace(p);
    setText(p.name);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape") setOpen(false);
  };

  const showPop = open && query.length >= 2 && (results.length > 0 || error || (!busy && query === text.trim()));

  return (
    <div className="sb" ref={wrap}>
      <div className="sb-field">
        <SearchIcon />
        <input
          type="text"
          value={text}
          placeholder="Ville, code postal ou adresse"
          aria-label="Rechercher un lieu"
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
        />
        {busy && <span className="sb-spin" aria-hidden="true" />}
        {text && !busy && (
          <button type="button" className="sb-clear" aria-label="Effacer" onClick={() => setText("")}>×</button>
        )}
        <button type="button" className="sb-locate" aria-label="Ma position" title="Ma position" onClick={onLocate}>
          <LocateIcon />
        </button>
      </div>
      {showPop && (
        <div className="sb-pop">
          {error && <div className="sb-note error">Recherche indisponible, réessaie dans un instant.</div>}
          {!error && results.length === 0 && <div className="sb-empty">Aucun lieu trouvé.</div>}
          {results.length > 0 && (
            <ul className="sb-list" role="listbox">
              {results.map((r, i) => (
                <li key={r.id} role="option" aria-selected={i === active} className={"sb-item" + (i === active ? " active" : "")} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(r); }}>
                  <span className={"sb-ico" + (r.kind === "address" ? " address" : "")}><PinIcon kind={r.kind} /></span>
                  <span className="sb-txt">
                    <span className="sb-name"><span className="sb-nm">{r.name}</span></span>
                    <span className="sb-ctx">{r.context}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
