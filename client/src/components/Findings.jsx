import { useState } from "react";
import { Icon } from "./Icons";
import { CATEGORIES, CATEGORY_ORDER } from "../lib/findings";

// The list of everything the analysis found, with filters.
export default function Findings({ findings, activeId, onSelect }) {
  const [filter, setFilter] = useState("all");

  const counts = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, findings.filter((f) => f.cat === c).length]));
  const visibleCats = filter === "all" ? CATEGORY_ORDER : [filter];

  return (
    <div className="findings">
      <div className="chips" role="group" aria-label="Filter findings">
        <button className={`chip ${filter === "all" ? "chip-on" : ""}`} onClick={() => setFilter("all")}>
          All <span className="chip-count">{findings.length}</span>
        </button>
        {CATEGORY_ORDER.map((c) => (
          <button key={c} className={`chip chip-${c} ${filter === c ? "chip-on" : ""}`} onClick={() => setFilter(c)}>
            {CATEGORIES[c].label} <span className="chip-count">{counts[c]}</span>
          </button>
        ))}
      </div>

      {visibleCats.map((cat) => {
        const meta = CATEGORIES[cat];
        const rows = findings.filter((f) => f.cat === cat);
        return (
          <section className={`group group-${cat}`} key={cat} aria-labelledby={`group-${cat}`}>
            <header className="group-head">
              <span className="group-icon"><Icon name={meta.icon} size={18} /></span>
              <div>
                <h3 id={`group-${cat}`}>{meta.label} <span className="count">{rows.length}</span></h3>
                <p>{meta.sub}</p>
              </div>
              <span className={`badge badge-${meta.source}`}>{meta.source === "client" ? "Stated by client" : "AI suggestion"}</span>
            </header>

            {rows.length === 0 ? (
              <p className="empty">Nothing in this group for this message.</p>
            ) : (
              <ul className="rows">
                {rows.map((f) => (
                  <li key={f.id}>
                    <button
                      className={`row row-${f.cat} ${activeId === f.id ? "is-active" : ""}`}
                      onClick={() => onSelect(activeId === f.id ? null : f.id)}
                      aria-pressed={activeId === f.id}
                    >
                      <strong>{f.title}</strong>
                      {f.quote && <q className="quote">{f.quote}</q>}
                      {f.detail && (
                        <span className="detail">
                          <span className="detail-label">{meta.detailLabel}</span>
                          {f.detail}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
