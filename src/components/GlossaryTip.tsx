import { useEffect, useRef, useState } from "react";
import { TERM_BY_ID, type Term } from "../lib/glossary";

interface Tip {
  term: Term;
  x: number;
  y: number;
  below: boolean;
  pinned: boolean;
}

const WIDTH = 280;

function targetOf(e: Event): HTMLElement | null {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-gl]") : null;
  return el && TERM_BY_ID.has(el.dataset.gl ?? "") ? el : null;
}

function place(el: HTMLElement, pinned: boolean): Tip {
  const r = el.getBoundingClientRect();
  const below = r.top < 150;
  const x = Math.min(Math.max(8, r.left + r.width / 2 - WIDTH / 2), window.innerWidth - WIDTH - 8);
  return { term: TERM_BY_ID.get(el.dataset.gl!)!, x, y: below ? r.bottom + 8 : r.top - 8, below, pinned };
}

export function GlossaryTip({ onOpenLexicon }: { onOpenLexicon: (id: string) => void }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const tipRef = useRef(tip);
  tipRef.current = tip;

  useEffect(() => {
    const over = (e: Event) => {
      const el = targetOf(e);
      if (el && !tipRef.current?.pinned) setTip(place(el, false));
    };
    const out = (e: Event) => {
      if (targetOf(e) && !tipRef.current?.pinned) setTip(null);
    };
    const click = (e: Event) => {
      const el = targetOf(e);
      if (el) {
        e.preventDefault();
        setTip(place(el, true));
        return;
      }
      if (e.target instanceof Element && e.target.closest(".gl-tip")) return;
      if (tipRef.current) setTip(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTip(null);
      if ((e.key === "Enter" || e.key === " ") && targetOf(e)) {
        e.preventDefault();
        setTip(place(targetOf(e)!, true));
      }
    };
    const hide = () => setTip((t) => (t?.pinned ? t : null));
    document.addEventListener("pointerover", over, true);
    document.addEventListener("pointerout", out, true);
    document.addEventListener("focusin", over, true);
    document.addEventListener("focusout", out, true);
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointerover", over, true);
      document.removeEventListener("pointerout", out, true);
      document.removeEventListener("focusin", over, true);
      document.removeEventListener("focusout", out, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!tip) return null;
  const t = tip.term;
  return (
    <div className={"gl-tip" + (tip.below ? " below" : "")} role="tooltip" style={{ left: tip.x, top: tip.y, width: WIDTH }}>
      <b>{t.label}</b>
      {t.full && <span className="gl-full">{t.full}</span>}
      <p>{t.plain}</p>
      {tip.pinned && (
        <button
          type="button"
          className="gl-more"
          onClick={() => {
            setTip(null);
            onOpenLexicon(t.id);
          }}
        >
          Voir le lexique
        </button>
      )}
    </div>
  );
}
