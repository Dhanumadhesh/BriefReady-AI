import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { reviewRequest } from "../api";
import { card, row } from "../lib/ui";
import ClientScope from "../components/ClientScope";
import Discussion from "../components/Discussion";

function Item({ item, send, busy, hasName }) {
  const [text, setText] = useState("");
  const act = async (action) => (await send({ action, reqId: item.id, rev: item.rev, text })) && setText("");
  const off = busy || !hasName;
  return (
    <article style={card}>
      <h2 style={{ fontSize: "1.1rem" }}>{item.id}: {item.title}</h2>
      <div style={row}><span className="tab-count">{item.status}</span><span>Version {item.version}</span></div>
      <p>{item.description}</p>
      {item.criteria?.length > 0 && (
        <>
          <strong>Acceptance criteria</strong>
          <ul>{item.criteria.map((c) => <li key={c.id}>{c.id}: {c.text}</li>)}</ul>
        </>
      )}
      {item.revising && <p role="status">This requirement is being revised. You can review it once the update is shared.</p>}
      <Discussion messages={item.messages} />
      <textarea aria-label={`Message about ${item.id}`} placeholder="Your comment, question or requested change" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      <div style={row}>
        <button className="btn btn-primary" disabled={off || item.revising || item.status === "Approved by Client"} onClick={() => act("approve")}>Approve</button>
        <button className="btn btn-secondary" disabled={off || item.revising || !text.trim()} onClick={() => act("modify")}>Request modification</button>
        <button className="btn btn-secondary" disabled={off || item.revising || !text.trim()} onClick={() => act("clarify")}>Ask for clarification</button>
        <button className="btn btn-secondary" disabled={off || !text.trim()} onClick={() => act("comment")}>Add comment</button>
      </div>
    </article>
  );
}

function Portal({ token }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    let live = true;
    reviewRequest(token)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [token]);

  const send = async (change) => {
    setBusy(true);
    setNotice("");
    try {
      setData(await reviewRequest(token, { ...change, name }));
      setError("");
      setNotice("Saved your response.");
      return true;
    } catch (e) {
      setError(e.message);
      if (e.status === 410 || e.status === 404) setData(null);
      if (e.status === 409) reviewRequest(token).then(setData).catch(() => {});
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: 16, display: "grid", gap: 12 }}>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading your review…</p>}
      {data && (
        <>
          <h1 style={{ fontSize: "1.5rem" }}>{data.project}</h1>
          <p>Review each requirement below. This link expires {new Date(data.expiresAt).toLocaleString()}.</p>
          <label>Your name (needed to respond) <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
          {notice && <p role="status">{notice}</p>}
          {data.scope && <ClientScope scope={data.scope} requirements={data.requirements} send={send} busy={busy} hasName={Boolean(name.trim())} />}
          {data.requirements.map((item) => <Item key={item.id} item={item} send={send} busy={busy} hasName={Boolean(name.trim())} />)}
        </>
      )}
    </main>
  );
}

export default function ReviewPage() {
  const token = useLocation().hash.slice(1);
  return <Portal key={token} token={token} />;
}
