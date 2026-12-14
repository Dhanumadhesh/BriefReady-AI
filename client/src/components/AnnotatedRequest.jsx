import { useEffect, useMemo, useRef } from "react";
import { buildSegments } from "../lib/quotes";

// Priority when two highlights overlap: unclear/vague are more important to see than confirmed.
const PRIORITY = ["unclear", "vague", "confirmed"];

// The client's original message with every finding marked in place.
// Clicking a highlight selects the matching finding (and the other way round).
export default function AnnotatedRequest({ text, findings, activeId, onSelect }) {
  const containerRef = useRef(null);

  const segments = useMemo(() => {
    const ranges = findings
      .filter((f) => f.range)
      .map((f) => ({ id: f.id, cat: f.cat, start: f.range.start, end: f.range.end }));
    return buildSegments(text, ranges);
  }, [text, findings]);

  // When a finding is selected from the list, bring its highlight into view
  useEffect(() => {
    if (!activeId) return;
    const el = containerRef.current?.querySelector("mark.is-active");
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);

  function handleClick(ids) {
    // Same words used by several findings: clicking again cycles through them
    const index = ids.indexOf(activeId);
    onSelect(ids[(index + 1) % ids.length]);
  }

  return (
    <div className="message" ref={containerRef}>
      {segments.map((seg) => {
        if (seg.ids.length === 0) return <span key={seg.start}>{seg.text}</span>;

        const cat = PRIORITY.find((c) => seg.cats.includes(c)) || seg.cats[0];
        const active = seg.ids.includes(activeId);
        return (
          <mark
            key={seg.start}
            className={`mk mk-${cat} ${active ? "is-active" : ""}`}
            role="button"
            tabIndex={0}
            aria-pressed={active}
            title={`${seg.cats.join(" + ")}: click to see details`}
            onClick={() => handleClick(seg.ids)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleClick(seg.ids);
              }
            }}
          >
            {seg.text}
          </mark>
        );
      })}
    </div>
  );
}
