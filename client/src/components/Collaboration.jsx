import { useEffect, useState } from "react";
import { collabRequest } from "../api";
import { card, row } from "../lib/ui";
import Discussion from "./Discussion";

function Shared({ item, send, busy }) {
  const [text, setText] = useState("");
  return (
    <article style={card}>
      <h4>{item.id}: {item.shared.title}</h4>
      <div style={row}>
        <span className="tab-count">{item.status}</span>
        <span>Shared version {item.shared.version}</span>
        {item.changed && (
          <>
            <strong>⚠ Changed since you shared it</strong>
            <button className="btn btn-primary" disabled={busy} onClick={() => send({ action: "share", reqId: item.id })}>Share updated version</button>
          </>
        )}
      </div>
      <p>{item.shared.description}</p>
      {item.approvals.length > 0 && (
        <details>
          <summary>Approval records ({item.approvals.length})</summary>
          {item.approvals.map((a, i) => (
            <p key={i}>Version {a.version} approved by {a.name} on {new Date(a.at).toLocaleString()}: {a.title}. {a.description}</p>
          ))}
        </details>
      )}
      <Discussion messages={item.messages} />
      <textarea aria-label={`Reply on ${item.id}`} rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      <div>
        <button className="btn btn-secondary" disabled={busy || !text.trim()} onClick={async () => (await send({ action: "reply", reqId: item.id, text })) && setText("")}>Send reply</button>
      </div>
    </article>
  );
}

export default function Collaboration({ projectId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState([]);
  const [days, setDays] = useState(7);
  const [includeCriteria, setIncludeCriteria] = useState(true);
  const [url, setUrl] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    collabRequest(projectId)
      .then((d) => live && (setData(d), setError("")))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [projectId, attempt]);

  const send = async (change) => {
    setBusy(true);
    try {
      const next = await collabRequest(projectId, change);
      setData(next);
      setError("");
      if (next.token) setUrl(`${window.location.origin}/review#${next.token}`);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const refresh = <button className="btn btn-secondary" onClick={() => setAttempt(attempt + 1)}>Refresh</button>;
  if (!data) return error ? <p role="alert">{error} {refresh}</p> : <p role="status">Loading collaboration…</p>;

  const count = (status) => data.items.filter((i) => i.status === status).length;
  const stats = [
    ["Shared", data.items.length],
    ["Awaiting review", count("Awaiting Review") + count("Re-review Required")],
    ["Approved", count("Approved by Client")],
    ["Modification requests", count("Modification Requested")],
    ["Clarification questions", count("Pending Clarification")],
    ["Client comments", data.items.flatMap((i) => i.messages).filter((m) => m.role === "client" && m.kind === "comment").length],
  ];

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={row}><h3>Client collaboration</h3>{refresh}</div>
      {error && <p role="alert">{error}</p>}
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
        {stats.map(([label, n]) => <div key={label} style={{ ...card, gap: 0 }}><strong>{n}</strong>{label}</div>)}
      </div>

      <section style={card}>
        <h4>Create a review link</h4>
        {data.requirements.length === 0 && <p>There are no requirements to share yet.</p>}
        {data.requirements.map((r) => (
          <label key={r.id}>
            <input type="checkbox" checked={picked.includes(r.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.id] : picked.filter((id) => id !== r.id))} /> {r.id}: {r.title}
          </label>
        ))}
        <div style={row}>
          <label><input type="checkbox" checked={includeCriteria} onChange={(e) => setIncludeCriteria(e.target.checked)} /> Include acceptance criteria</label>
          <select aria-label="Link expires after" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[1, 7, 30].map((d) => <option key={d} value={d}>Expires in {d} day{d > 1 ? "s" : ""}</option>)}
          </select>
          <button className="btn btn-primary" disabled={busy || !picked.length} onClick={() => send({ action: "createLink", reqIds: picked, days, includeCriteria })}>Create link</button>
        </div>
        <small>Anyone with a link can act on it, and sees the whole discussion on its requirements.</small>
        {url && (
          <div style={row}>
            <input readOnly aria-label="New review link" value={url} onFocus={(e) => e.target.select()} style={{ flex: 1, minWidth: 0 }} />
            <button className="btn btn-secondary" onClick={() => navigator.clipboard?.writeText(url)}>Copy link</button>
            <small>Copy it now. It can’t be shown again.</small>
          </div>
        )}
        {data.links.map((l) => (
          <div key={l.id} style={row}>
            <span>{l.reqIds.join(", ")}: {l.state}, expires {new Date(l.expiresAt).toLocaleString()}</span>
            {l.state === "Active" && <button className="btn btn-secondary" disabled={busy} onClick={() => send({ action: "revoke", linkId: l.id })}>Revoke</button>}
          </div>
        ))}
      </section>

      {data.items.length === 0 && <p>Nothing shared yet.</p>}
      {data.items.map((item) => <Shared key={item.id} item={item} send={send} busy={busy} />)}
    </div>
  );
}
