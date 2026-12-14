import { useState } from "react";
import { card, row } from "../lib/ui";
import ChangeForm from "./ChangeForm";

function Request({ r, send, busy, hasName }) {
  const [comment, setComment] = useState("");
  const answer = (approve) => send({ action: "decideChange", requestId: r.id, approve, comment });
  return (
    <div style={card}>
      <strong>{r.id} ({r.kind}{r.reqId ? ` ${r.reqId}` : ""}): {r.status}</strong>
      {r.original && <span>Current: {r.original.title}. {r.original.description}</span>}
      <span>{r.proposed ? `Proposed: ${r.proposed.title}. ${r.proposed.description}` : "Proposed: remove from scope."}</span>
      <span>Reason: {r.reason}</span>
      {r.clientDecision && <span>{r.clientDecision.by} {r.clientDecision.approved ? "approved" : "declined"} this.</span>}
      {r.response && <span>Decision note: {r.response}</span>}
      {r.needsAnswer && (
        <>
          <textarea aria-label={`Comment on ${r.id}`} placeholder="Comment (required to decline)" rows={2} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
          <div style={row}>
            <button className="btn btn-primary" disabled={busy || !hasName} onClick={() => answer(true)}>Approve change</button>
            <button className="btn btn-secondary" disabled={busy || !hasName || !comment.trim()} onClick={() => answer(false)}>Decline change</button>
          </div>
        </>
      )}
    </div>
  );
}

export default function ClientScope({ scope, requirements, send, busy, hasName }) {
  return (
    <section style={card}>
      <h2 style={{ fontSize: "1.1rem" }}>Scope and change requests</h2>
      <span>Scope version {scope.version}, frozen {new Date(scope.at).toLocaleDateString()}.</span>
      {scope.requests.map((r) => <Request key={r.id} r={r} send={send} busy={busy} hasName={hasName} />)}
      <details>
        <summary>Request a change</summary>
        <ChangeForm
          options={requirements.filter((r) => scope.reqIds.includes(r.id))}
          disabled={busy || !hasName}
          onSubmit={(f) => send({ action: "requestChange", ...f })}
        />
      </details>
    </section>
  );
}
