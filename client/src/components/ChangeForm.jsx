import { useState } from "react";

const EMPTY = { kind: "modify", reqId: "", title: "", description: "", reason: "" };

export default function ChangeForm({ options, onSubmit, disabled }) {
  const [f, setF] = useState(EMPTY);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = (e) => {
    const r = options.find((x) => x.id === e.target.value);
    setF({ ...f, reqId: e.target.value, title: r?.title ?? "", description: r?.description ?? "" });
  };
  const ready = f.reason.trim() && (f.kind === "add" || f.reqId) && (f.kind === "remove" || (f.title.trim() && f.description.trim()));
  const box = (k, label, max) => (
    <label>{label}
      <textarea style={{ width: "100%" }} rows={2} maxLength={max} value={f[k]} onChange={set(k)} />
    </label>
  );
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <select aria-label="Type of change" value={f.kind} onChange={(e) => setF({ ...EMPTY, kind: e.target.value })}>
        <option value="modify">Change a requirement</option>
        <option value="add">Add a requirement</option>
        <option value="remove">Remove a requirement</option>
      </select>
      {f.kind !== "add" && (
        <select aria-label="Requirement" value={f.reqId} onChange={pick} style={{ maxWidth: "100%" }}>
          <option value="">Choose a requirement…</option>
          {options.map((r) => <option key={r.id} value={r.id}>{r.id}: {r.title}</option>)}
        </select>
      )}
      {f.kind !== "remove" && <>{box("title", "Proposed title", 600)}{box("description", "Proposed description", 2000)}</>}
      {box("reason", "Reason", 2000)}
      <div>
        <button className="btn btn-primary" disabled={disabled || !ready} onClick={async () => (await onSubmit(f)) && setF(EMPTY)}>Submit change request</button>
      </div>
    </div>
  );
}
