import { useEffect, useState } from "react";
import { changeTrace, fetchTrace } from "../api";
import { diffWords } from "../lib/diff";

const STATUSES = ["Open", "In progress", "Completed", "Needs clarification"];
const card = { border: "1px solid rgba(128,128,128,.3)", borderRadius: 12, padding: 14, minWidth: 0 };
const row = { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" };
const col = { display: "grid", gap: 10 };
const text = (v) => `${v.title}\n${v.description}\n[${v.status}]`;
const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

const briefEntries = (brief) =>
  Object.entries(brief ?? {}).flatMap(([name, value]) =>
    [value].flat().filter((v) => typeof v === "string" && v).map((v) => `${name.replaceAll("_", " ")}: ${v}`)
  );

function Requirement({ r, all, entries, criteria, acceptance, send, busy, onNavigate }) {
  const [draft, setDraft] = useState(null);
  const [cmp, setCmp] = useState([1, r.versions.length]);
  const act = (change) => send({ reqId: r.id, ...change });
  const acs = (acceptance?.items ?? [])
    .flatMap((i) => i.criteria)
    .filter((c) => criteria[c.id]?.req === r.id);
  const needs = r.deps.map((d) => all.find((x) => x.id === d));
  const dependents = all.filter((x) => x.deps.includes(r.id));
  const blockers = needs.filter((x) => x.status !== "Completed");
  const [from, to] = cmp.map((n) => r.versions[n - 1] ?? r.versions[0]);
  const link = (x) => (
    <button key={x.id} className="btn btn-secondary" onClick={() => jump(x.id)}>
      {x.id}: {x.title} ({x.status})
    </button>
  );

  return (
    <article id={r.id} style={{ ...card, ...col }}>
      <h4>{r.id}: {r.title}</h4>
      <div style={row}>
        <span className="tab-count">{r.classification}</span>
        <span className="tab-count">{r.status}</span>
        {blockers.length > 0 && <strong>⛔ Blocked by {blockers.map((b) => b.id).join(", ")}</strong>}
        {r.review && (
          <>
            <strong>⚠ Review linked brief and criteria</strong>
            <button className="btn btn-secondary" disabled={busy} onClick={() => act({ action: "reviewed" })}>Mark reviewed</button>
          </>
        )}
      </div>
      <p>{r.description}</p>
      <blockquote id={`${r.id}-source`}>{r.quote ? `Client said: “${r.quote}”` : "No verified source quote."}</blockquote>
      <div style={row}>
        <button className="btn btn-secondary" onClick={() => onNavigate("analysis")}>Open client message</button>
        <button className="btn btn-secondary" onClick={() => setDraft({ title: r.title, description: r.description, status: r.status, summary: "" })}>Edit</button>
      </div>

      {draft && (
        <div style={col}>
          {["title", "description", "summary"].map((k) => (
            <label key={k}>
              {k === "summary" ? "Change summary" : k}
              <textarea style={{ width: "100%" }} rows={k === "description" ? 3 : 1} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
            </label>
          ))}
          <div style={row}>
            <select aria-label="Status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <button className="btn btn-primary" disabled={busy} onClick={async () => (await act({ action: "edit", ...draft })) && setDraft(null)}>Save</button>
            <button className="btn btn-secondary" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </div>
      )}

      <details>
        <summary>Brief links ({r.sections.length})</summary>
        <button className="btn btn-secondary" onClick={() => onNavigate("brief")}>Open brief</button>
        {[...new Set([...entries, ...r.sections])].map((s) => (
          <label key={s} style={{ display: "block" }}>
            <input
              type="checkbox"
              disabled={busy}
              checked={r.sections.includes(s)}
              onChange={(e) => act({ action: "sections", sections: e.target.checked ? [...r.sections, s] : r.sections.filter((x) => x !== s) })}
            />{" "}
            {s}
            {!entries.includes(s) && <strong> (changed or removed in brief: review)</strong>}
          </label>
        ))}
      </details>

      <details>
        <summary>Acceptance criteria ({acs.length})</summary>
        {acs.length === 0 && <p>No acceptance criteria yet.</p>}
        <ul>{acs.map((c) => <li key={c.id}>{criteria[c.id].id}: {c.text}</li>)}</ul>
        <button className="btn btn-secondary" onClick={() => onNavigate("criteria")}>Open criteria</button>
      </details>

      <details open={r.deps.length > 0}>
        <summary>Dependencies ({r.deps.length} prerequisite, {dependents.length} dependent)</summary>
        {needs.map((x) => (
          <div key={x.id} style={row}>
            {link(x)} <span>→ {r.id}</span>
            <button className="btn btn-secondary" disabled={busy} onClick={() => act({ action: "removeDep", dependsOn: x.id })}>Remove</button>
          </div>
        ))}
        {dependents.length > 0 && <div style={row}>Needed by: {dependents.map(link)}</div>}
        <select aria-label="Add prerequisite" value="" disabled={busy} style={{ maxWidth: "100%" }} onChange={(e) => act({ action: "addDep", dependsOn: e.target.value })}>
          <option value="">Add prerequisite…</option>
          {all.filter((x) => x.id !== r.id && !r.deps.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.id}: {x.title}</option>)}
        </select>
      </details>

      <details>
        <summary>Version history ({r.versions.length})</summary>
        {r.versions.map((v) => (
          <div key={v.v} style={row}>
            <span>v{v.v}, {new Date(v.at).toLocaleString()}, {v.by}: {v.summary}</span>
            {v.v < r.versions.length && <button className="btn btn-secondary" disabled={busy} onClick={() => act({ action: "restore", version: v.v })}>Restore</button>}
          </div>
        ))}
        <div style={row}>
          Compare
          {[0, 1].map((i) => (
            <select key={i} aria-label={i ? "To version" : "From version"} value={cmp[i]} onChange={(e) => setCmp(cmp.map((n, k) => (k === i ? Number(e.target.value) : n)))}>
              {r.versions.map((v) => <option key={v.v} value={v.v}>v{v.v}</option>)}
            </select>
          ))}
        </div>
        <p>
          {diffWords(text(from), text(to)).map((p, i) =>
            p.type === "added" ? <ins key={i}>{p.text} </ins> : p.type === "removed" ? <del key={i}>{p.text} </del> : `${p.text} `
          )}
        </p>
        <small>Underlined is added, struck through is removed. A changed word shows as both.</small>
      </details>
    </article>
  );
}

export default function Traceability({ projectId, brief, acceptance, onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [f, setF] = useState({ id: "", status: "", classification: "", dependency: "", source: "" });

  useEffect(() => {
    let live = true;
    fetchTrace(projectId)
      .then((res) => live && (setData(res.trace), setError("")))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [projectId, attempt]);

  const send = async (change) => {
    setBusy(true);
    try {
      setData((await changeTrace(projectId, change)).trace);
      setError("");
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return error ? (
      <p role="alert">{error} <button className="btn btn-secondary" onClick={() => setAttempt(attempt + 1)}>Retry</button></p>
    ) : <p role="status">Loading traceability…</p>;
  }

  const all = data.reqs;
  const blocked = (r) => r.deps.some((d) => all.find((x) => x.id === d)?.status !== "Completed");
  const withAc = new Set((acceptance?.items ?? []).flatMap((i) => i.criteria).map((c) => data.criteria[c.id]?.req));
  const stats = [
    ["Total", all.length],
    ["With source", all.filter((r) => r.quote).length],
    ["Linked to brief", all.filter((r) => r.sections.length).length],
    ["With criteria", all.filter((r) => withAc.has(r.id)).length],
    ["Without criteria", all.filter((r) => !withAc.has(r.id)).length],
    ["With dependencies", all.filter((r) => r.deps.length).length],
    ["Blocked", all.filter(blocked).length],
    ["With history", all.filter((r) => r.versions.length > 1).length],
  ];
  const shown = all.filter(
    (r) =>
      r.id.toLowerCase().includes(f.id.trim().toLowerCase()) &&
      (!f.status || r.status === f.status) &&
      (!f.classification || r.classification === f.classification) &&
      (!f.dependency || (f.dependency === "Blocked" ? blocked(r) : f.dependency === "Has dependencies" ? r.deps.length > 0 : r.deps.length === 0)) &&
      (!f.source || Boolean(r.quote) === (f.source === "Has source"))
  );
  const filter = (key, label, options) => (
    <select aria-label={label} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}: all</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <div style={col}>
      <h3>Requirement traceability</h3>
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
        {stats.map(([label, n]) => <div key={label} style={card}><strong>{n}</strong><div>{label}</div></div>)}
      </div>
      <div style={row}>
        <input aria-label="Requirement ID" placeholder="REQ-001" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })} />
        {filter("status", "Status", STATUSES)}
        {filter("classification", "Classification", ["Confirmed", "Unclear"])}
        {filter("dependency", "Dependency", ["Blocked", "Has dependencies", "No dependencies"])}
        {filter("source", "Source", ["Has source", "No source"])}
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Saving…</p>}
      {shown.length === 0 && <p>No requirements to show.</p>}
      {shown.map((r) => (
        <Requirement key={`${r.id}-${r.versions.length}`} r={r} all={all} entries={briefEntries(brief)} criteria={data.criteria} acceptance={acceptance} send={send} busy={busy} onNavigate={onNavigate} />
      ))}
    </div>
  );
}
