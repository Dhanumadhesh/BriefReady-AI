import { useEffect, useState } from "react";
import { scopeRequest } from "../api";
import { card, row } from "../lib/ui";
import ChangeForm from "./ChangeForm";

const List = ({ label, items }) => <div><strong>{label}:</strong> {items.length ? items.join("; ") : "none found"}</div>;

function Request({ r, links, send, busy }) {
  const [reason, setReason] = useState("");
  const m = r.impact;
  const usable = links.filter((l) => !r.reqId || l.reqIds.includes(r.reqId));
  const waiting = r.sentTo && !r.clientDecision?.approved;
  return (
    <article style={card}>
      <h4>{r.id} ({r.kind}{r.reqId ? ` ${r.reqId}` : ""}): {r.status}</h4>
      <span>{r.by} ({r.role}), {new Date(r.at).toLocaleString()}. Reason: {r.reason}</span>
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))" }}>
        <div style={card}><strong>Baseline version {r.baseVersion}</strong><span>{r.original ? `${r.original.title}. ${r.original.description}` : "Not in scope."}</span></div>
        <div style={card}><strong>Proposed</strong><span>{r.proposed ? `${r.proposed.title}. ${r.proposed.description}` : "Removed from scope."}</span></div>
      </div>
      <details>
        <summary>Impact when requested</summary>
        <div>Requirements in scope: {m.scopeSize.before} → {m.scopeSize.after}</div>
        <List label="Dependent requirements" items={m.dependents} />
        <List label="Prerequisites" items={m.prerequisites} />
        <List label="Brief sections" items={m.sections} />
        <List label="Possibly related deliverables" items={m.deliverables} />
        <List label="Acceptance criteria" items={m.criteria} />
        <List label="Risks" items={m.risks.map((x) => `${x.level}: ${x.title}`)} />
      </details>
      {r.clientDecision && <span>Client {r.clientDecision.by} {r.clientDecision.approved ? "approved" : "declined"}. {r.clientDecision.comment}</span>}
      {r.status !== "Pending" ? (
        <span>{r.status} by {r.decidedBy} on {new Date(r.decidedAt).toLocaleString()}: {r.decisionReason}{r.resultVersion && ` (created version ${r.resultVersion})`}</span>
      ) : (
        <>
          {waiting && <strong>Waiting for client approval.</strong>}
          {r.role === "freelancer" && !r.clientDecision && (
            <select aria-label="Send to client for approval" value={r.sentTo ?? ""} disabled={busy} onChange={(e) => send({ action: "sendToClient", requestId: r.id, linkId: e.target.value })} style={{ maxWidth: "100%" }}>
              <option value="" disabled>{usable.length ? "Need client approval? Send to a link…" : "No active review link for this"}</option>
              {usable.map((l) => <option key={l.id} value={l.id}>Link for {l.reqIds.join(", ")}, expires {new Date(l.expiresAt).toLocaleDateString()}</option>)}
            </select>
          )}
          <textarea aria-label={`Decision reason for ${r.id}`} placeholder="Reason for your decision" rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div style={row}>
            <button className="btn btn-primary" disabled={busy || waiting || !reason.trim()} onClick={() => send({ action: "approve", requestId: r.id, reason })}>Approve</button>
            <button className="btn btn-secondary" disabled={busy || !reason.trim()} onClick={() => send({ action: "reject", requestId: r.id, reason })}>Reject</button>
          </div>
        </>
      )}
    </article>
  );
}

export default function Scope({ projectId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    scopeRequest(projectId)
      .then((d) => live && (setData(d), setError("")))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [projectId, attempt]);

  const send = async (body) => {
    setBusy(true);
    setError("");
    try {
      setData(await scopeRequest(projectId, body));
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const retry = <button className="btn btn-secondary" onClick={() => setAttempt(attempt + 1)}>Refresh</button>;
  if (!data) return error ? <p role="alert">{error} {retry}</p> : <p role="status">Loading scope…</p>;

  const base = data.versions.at(-1);
  // Same rule as the backend: only client-approved requirements can be selected for the freeze.
  const approvedIds = data.requirements.filter((r) => r.approved).map((r) => r.id);
  const chosen = (picked ?? approvedIds).filter((id) => approvedIds.includes(id));

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={row}><h3>Scope and change requests</h3>{retry}</div>
      {error && <p role="alert">{error}</p>}

      {!base ? (
        <section style={card}>
          <h4>Freeze the scope</h4>
          <span>Only client-approved requirements can be frozen; they are preselected. Frozen wording can then change only through an approved change request.</span>
          {data.requirements.length === 0 && <p role="status">No requirements yet. Analyse a client request first.</p>}
          {data.requirements.length > 0 && !approvedIds.length && <p role="status">No requirement is client-approved yet. Share a review link in the Client Collaboration tab and ask the client to approve.</p>}
          {data.requirements.map((r) => (
            <label key={r.id}>
              <input type="checkbox" checked={chosen.includes(r.id)} disabled={!r.approved} onChange={(e) => setPicked(e.target.checked ? [...chosen, r.id] : chosen.filter((id) => id !== r.id))} /> {r.id}: {r.title} {r.approved ? "(client approved)" : "(not client approved, cannot be frozen)"}
            </label>
          ))}
          <div><button className="btn btn-primary" disabled={busy || !chosen.length} onClick={() => send({ action: "freeze", reqIds: chosen })}>Freeze {chosen.length} requirement{chosen.length === 1 ? "" : "s"}</button></div>
        </section>
      ) : (
        <>
          <strong>Current scope: version {base.v}, frozen {new Date(base.at).toLocaleString()}</strong>
          {data.drift.map((d) => <p key={d}>⚠ {d}</p>)}
          {[...data.versions].reverse().map((v) => (
            <details key={v.v} style={card}>
              <summary>Version {v.v}: {v.source}, {new Date(v.at).toLocaleString()}, by {v.by} ({v.requirements.length} requirements)</summary>
              <ul>
                {v.requirements.map((r) => (
                  <li key={r.id}>{r.id}: {r.title}. {r.description}{r.criteria.length > 0 && <ul>{r.criteria.map((c) => <li key={c.id}>{c.id}: {c.text}</li>)}</ul>}</li>
                ))}
              </ul>
            </details>
          ))}
          <details style={card}>
            <summary>New change request</summary>
            <ChangeForm options={base.requirements} disabled={busy} onSubmit={(f) => send({ action: "request", ...f })} />
          </details>
          {data.requests.length === 0 && <p>No change requests yet.</p>}
          {[...data.requests].reverse().map((r) => <Request key={r.id} r={r} links={data.links} send={send} busy={busy} />)}
        </>
      )}
    </div>
  );
}
