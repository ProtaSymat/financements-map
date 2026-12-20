import { memo } from "react";
import { annotate } from "../lib/glossary";

export const Glossed = memo(function Glossed({ text }: { text: string }) {
  return (
    <>
      {annotate(text).map((s, i) =>
        s.term ? (
          <abbr key={i} className="gl" data-gl={s.term.id} tabIndex={0}>
            {s.text}
          </abbr>
        ) : (
          s.text
        ),
      )}
    </>
  );
});
