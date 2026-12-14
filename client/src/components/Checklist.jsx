import { useState } from "react";
import { Icon } from "./Icons";
import { checklistToMarkdown, copyText } from "../lib/export";
import { useToast } from "../hooks/toast-context";

export default function Checklist({ items, onChange }) {
  const toast = useToast();
  const [draft, setDraft] = useState("");

  const done = items.filter((i) => i.done).length;
  const percent = items.length ? Math.round((done / items.length) * 100) : 0;

  const toggle = (id) => onChange(items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)));
  const edit = (id, text) => onChange(items.map((i) => (i.id === id ? { ...i, text } : i)));
  const remove = (id) => onChange(items.filter((i) => i.id !== id));

  function add(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onChange([...items, { id: `k${Date.now()}`, text, done: false }]);
    setDraft("");
  }

  async function handleCopy() {
    toast((await copyText(checklistToMarkdown(items))) ? "Checklist copied" : "Could not copy", "ok");
  }

  return (
    <section className="checklist" aria-labelledby="checklist-title">
      <header className="section-head">
        <div>
          <h3 id="checklist-title">Deliverables checklist</h3>
          <p>Built from confirmed requirements only. Add your own items as you scope the work.</p>
        </div>
        <button className="btn btn-secondary" onClick={handleCopy} disabled={items.length === 0}>
          <Icon name="copy" /> Copy checklist
        </button>
      </header>

      <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Checklist progress">
        <div className="progress-bar" style={{ width: `${percent}%` }} />
      </div>
      <p className="progress-label">{done} of {items.length} done</p>

      {items.length === 0 && <p className="empty">No confirmed deliverables yet. Add one below once the client confirms the scope.</p>}

      <ul className="todo">
        {items.map((item) => (
          <li key={item.id} className={item.done ? "is-done" : ""}>
            <input type="checkbox" checked={item.done} onChange={() => toggle(item.id)} aria-label={`Mark done: ${item.text}`} />
            <input className="todo-text" value={item.text} onChange={(e) => edit(item.id, e.target.value)} aria-label="Checklist item" />
            <button className="btn btn-icon btn-sm" onClick={() => remove(item.id)} aria-label={`Delete: ${item.text}`}>
              <Icon name="trash" size={15} />
            </button>
          </li>
        ))}
      </ul>

      <form className="add-row" onSubmit={add}>
        <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a deliverable" aria-label="New checklist item" />
        <button className="btn btn-secondary" type="submit" disabled={!draft.trim()}><Icon name="plus" /> Add</button>
      </form>
    </section>
  );
}
