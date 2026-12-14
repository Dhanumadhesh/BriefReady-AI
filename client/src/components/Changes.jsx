import { useEffect, useState } from "react";
import { changeRequest } from "../api";
import { card, row } from "../lib/ui";

const EMPTY = { reqId: "", title: "", description: "", reason: "" };
const grid = { display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" };

const Risk = ({ r }) => (
  <li style={{ ...card, gap: 4 }}>
    <strong>{r.level} risk: {r.title}</strong>
    <span>{r.reason}</span>
    <small>Likelihood: {r.likelihood}. Impact: {r.impact}.</small>
    <span>Mitigation: {r.mitigation}</span>
  </li>
);
const Risks = ({ list }) => <ul style={{ display: "grid", gap: 8, listStyle: "none", padding: 0 }}>{list.map((r, i) => <Risk key={i} r={r} />)}</ul>;
const Bullets = ({ label, items }) => (
  <div>
    <strong>{label}</strong>
    {items.length ? <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <div>None found.</div>}
  </div>
);

function Change({ c, send, busy }) {
  const [reason, setReason] = useState("");
  const m = c.impact;
  return (
    <article style={card}>
      <h4>{c.id} for {c.reqId}: {c.status}</h4>
      <span>Why: {c.reason}</span>
      <div style={grid}>
        {[["Original", c.original], ["Proposed", c.proposed]].map(([label, v]) => (
          <div key={label} style={card}><strong>{label}</strong><span>{v.title}</span><span>{v.description}</span></div>
        ))}
      </div>
      <details>
        <summary>Impact when proposed</summary>
        <div style={grid}>
          <Bullets label="Dependent requirements" items={m.dependents} />
          <Bullets label="Prerequisites" items={m.prerequisites} />
          <Bullets label="Current blockers" items={m.blockers} />
          <Bullets label="Linked brief sections" items={m.sections} />
          <Bullets label="Possibly related deliverables (word match)" items={m.deliverables} />
          <Bullets label="Acceptance criteria" items={m.criteria} />
        </div>
        <p>Client review status: {m.clientStatus}</p>
        <Risks list={m.risks} />
      </details>
      {c.ai && (
        <div style={card}>
          <strong>AI assessment (check before relying on it)</strong>
          <p>{c.ai.summary}</p>
          <Bullets label="Questions to ask" items={c.ai.questions} />
          <Bullets label="Recommendations" items={c.ai.recommendations} />
        </div>
      )}
      {c.status === "Proposed" ? (
        <>
          <textarea aria-label={`Decision reason for ${c.id}`} placeholder="Reason for your decision" rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div style={row}>
            <button className="btn btn-secondary" disabled={busy} onClick={() => send({ action: "assess", changeId: c.id })}>{c.ai ? "Assess again" : "Assess with AI"}</button>
            <button className="btn btn-primary" disabled={busy || !reason.trim()} onClick={() => send({ action: "accept", changeId: c.id, reason })}>Accept change</button>
            <button className="btn btn-secondary" disabled={busy || !reason.trim()} onClick={() => send({ action: "reject", changeId: c.id, reason })}>Reject change</button>
          </div>
        </>
      ) : (
        <span>{c.status} by {c.decidedBy} on {new Date(c.decidedAt).toLocaleString()}: {c.decisionReason}</span>
      )}
    </article>
  );
}

export default function Changes({ projectId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [filter, setFilter] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    changeRequest(projectId)
      .then((d) => live && (setData(d), setError("")))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [projectId, attempt]);

  const send = async (body) => {
    setBusy(true);
    setError("");
    try {
      setData(await changeRequest(projectId, body));
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const retry = <button className="btn btn-secondary" onClick={() => setAttempt(attempt + 1)}>Refresh</button>;
  if (!data) return error ? <p role="alert">{error} {retry}</p> : <p role="status">Checking risks…</p>;

  const pick = (id) => {
    const r = data.requirements.find((x) => x.id === id);
    setForm(r ? { reqId: id, title: r.title, description: r.description, reason: "" } : EMPTY);
  };
  const shown = data.risks.filter((r) => !filter || r.level === filter);

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={row}><h3>Changes and risks</h3>{retry}</div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Working…</p>}

      <section style={card}>
        <h4>Propose a change</h4>
        <select aria-label="Requirement" value={form.reqId} onChange={(e) => pick(e.target.value)} style={{ maxWidth: "100%" }}>
          <option value="">Choose a requirement…</option>
          {data.requirements.map((r) => <option key={r.id} value={r.id}>{r.id}: {r.title}</option>)}
        </select>
        {form.reqId && (
          <>
            {[["title", "New title", 600], ["description", "New description", 2000], ["reason", "Why change it?", 2000]].map(([k, label, max]) => (
              <label key={k}>{label}
                <textarea style={{ width: "100%" }} rows={2} maxLength={max} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              </label>
            ))}
            <div><button className="btn btn-primary" disabled={busy || !form.reason.trim()} onClick={async () => (await send({ action: "propose", ...form })) && setForm(EMPTY)}>Analyse impact</button></div>
          </>
        )}
        <small>Nothing changes until you accept a proposal.</small>
      </section>

      {[...data.changes].reverse().map((c) => <Change key={c.id} c={c} send={send} busy={busy} />)}
      {data.changes.length === 0 && <p>No proposed changes yet.</p>}

      <div style={row}>
        <h4>Project risks ({data.risks.length})</h4>
        <select aria-label="Risk level" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All levels</option>
          {["High", "Medium", "Low"].map((l) => <option key={l}>{l}</option>)}
        </select>
      </div>
      <small>Found by fixed rules from your saved project data. Likelihood and impact are rule-based estimates.</small>
      {shown.length === 0 ? <p>No risks found at this level.</p> : <Risks list={shown} />}
    </div>
  );
}
