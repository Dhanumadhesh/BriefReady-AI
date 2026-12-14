import { useEffect, useState } from "react";
import { activityRequest } from "../api";
import { card, row } from "../lib/ui";

const TYPES = { project: "Project", requirement: "Requirements", brief: "Brief and criteria", client: "Client collaboration", decision: "Decisions", scope: "Scope and change requests" };
const EMPTY = { decision: "", reason: "", reqId: "" };

export default function Timeline({ projectId }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [type, setType] = useState("");
  const [actor, setActor] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    activityRequest(projectId, undefined, all)
      .then((d) => live && (setItems(d.activities), setError("")))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [projectId, all, attempt]);

  const record = async () => {
    setBusy(true);
    try {
      const d = await activityRequest(projectId, form);
      setForm(EMPTY);
      if (all) setAttempt((n) => n + 1);
      else setItems(d.activities);
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const actors = [...new Set((items ?? []).map((a) => a.actor))];
  const shown = (items ?? []).filter((a) => (!type || a.type === type) && (!actor || a.actor === actor));
  const field = (key, label, max) => (
    <label>
      {label}
      <textarea style={{ width: "100%" }} rows={key === "reason" ? 2 : 1} maxLength={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={row}>
        <h3>Activity timeline</h3>
        <button className="btn btn-secondary" onClick={() => setAttempt(attempt + 1)}>Refresh</button>
      </div>

      <details style={card}>
        <summary>Record a decision</summary>
        {field("decision", "Decision", 200)}
        {field("reason", "Reason", 2000)}
        <div style={row}>
          <input aria-label="Related requirement ID (optional)" placeholder="REQ-001 (optional)" value={form.reqId} onChange={(e) => setForm({ ...form, reqId: e.target.value.trim().toUpperCase() })} />
          <button className="btn btn-primary" disabled={busy || !form.decision.trim() || !form.reason.trim()} onClick={record}>Save decision</button>
        </div>
        <small>Saved decisions can’t be edited or deleted.</small>
      </details>

      <div style={row}>
        <select aria-label="Activity type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All activity</option>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="User" value={actor} onChange={(e) => setActor(e.target.value)}>
          <option value="">All users</option>
          {actors.map((a) => <option key={a}>{a}</option>)}
        </select>
        <label><input type="checkbox" checked={all} onChange={(e) => { setAll(e.target.checked); setItems(null); setActor(""); }} /> All my projects, including deleted</label>
      </div>

      {error && <p role="alert">{error}</p>}
      {!items && !error && <p role="status">Loading activity…</p>}
      {items && shown.length === 0 && <p>No activity to show.</p>}
      <ol style={{ display: "grid", gap: 8, listStyle: "none", padding: 0 }}>
        {shown.map((a) => (
          <li key={a.id} style={{ ...card, gap: 4 }}>
            <strong>{a.action}{a.reqId && ` (${a.reqId})`}</strong>
            <small>{a.actor} ({a.role}), {new Date(a.at).toLocaleString()}{all && `, ${a.projectTitle}`}</small>
            {a.detail && <span>{a.detail}</span>}
            {a.reason && <span style={{ whiteSpace: "pre-wrap" }}>{a.type === "decision" ? "Reason" : "Message"}: {a.reason}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
