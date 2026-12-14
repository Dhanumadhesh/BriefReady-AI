import { useMemo, useState } from "react";
import { Icon } from "./Icons";
import { copyText, questionsToMessage } from "../lib/export";
import { useToast } from "../hooks/toast-context";

const PRIORITIES = ["High", "Medium", "Low"];

const PRIORITY_REASON = {
  High: "Blocks development or changes core scope, architecture, or cost.",
  Medium: "Clarifies feature behavior before implementation.",
  Low: "Helpful polish or secondary detail.",
};

export default function Questions({ questions, answered = [], onToggleAnswered, onEditQuestion }) {
  const toast = useToast();
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(() => new Set(questions.map((_, i) => i)));
  const [localAnswered, setLocalAnswered] = useState(() => new Set());
  const [editingIdx, setEditingIdx] = useState(null);
  const [draftText, setDraftText] = useState("");
  // The message is generated from the selection, and stays editable until the selection changes
  const [edit, setEdit] = useState({ key: "", text: "" });

  const answeredSet = useMemo(() => new Set(onToggleAnswered ? answered : localAnswered), [answered, localAnswered, onToggleAnswered]);

  function toggleAnswered(i) {
    if (onToggleAnswered) {
      onToggleAnswered(i);
    } else {
      setLocalAnswered((prev) => {
        const next = new Set(prev);
        if (next.has(i)) next.delete(i);
        else next.add(i);
        return next;
      });
    }
  }

  const selectionKey = [...selected].sort((a, b) => a - b).join(",");
  const generated = useMemo(
    () => questionsToMessage(questions.filter((_, i) => selected.has(i))),
    [questions, selected]
  );
  const message = edit.key === selectionKey ? edit.text : generated;

  const toggle = (i) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  async function copy(text, label) {
    toast((await copyText(text)) ? label : "Could not copy", "ok");
  }

  const visible = questions.map((q, i) => ({ ...q, i })).filter((q) => filter === "all" || q.priority === filter);

  return (
    <div className="split">
      <section aria-labelledby="questions-title">
        <header className="section-head">
          <div>
            <h3 id="questions-title">Questions for the client</h3>
            <p>AI suggestions, most important first. Untick any you don&rsquo;t want to send.</p>
          </div>
        </header>

        <div className="chips" role="group" aria-label="Filter by priority">
          <button className={`chip ${filter === "all" ? "chip-on" : ""}`} onClick={() => setFilter("all")}>All <span className="chip-count">{questions.length}</span></button>
          {PRIORITIES.map((p) => (
            <button key={p} className={`chip ${filter === p ? "chip-on" : ""}`} onClick={() => setFilter(p)}>
              {p} <span className="chip-count">{questions.filter((q) => q.priority === p).length}</span>
            </button>
          ))}
        </div>

        {questions.length === 0 && <p className="empty">No questions were generated for this message.</p>}

        <ul className="qlist">
          {visible.map((q) => {
            const isAnswered = answeredSet.has(q.i);
            return (
              <li key={q.i} className={`q q-${q.priority.toLowerCase()} ${isAnswered ? "is-answered" : ""}`}>
                <input type="checkbox" checked={selected.has(q.i)} onChange={() => toggle(q.i)} aria-label={`Include question: ${q.question}`} />
                <div className="q-body">
                  <div className="q-meta">
                    <span className={`priority priority-${q.priority.toLowerCase()}`}>{q.priority}</span>
                    {q.issue_key && <span className="q-topic">{q.issue_key.replace(/-/g, " ")}</span>}
                    <button
                      type="button"
                      className={`status-pill ${isAnswered ? "status-resolved" : "status-open"}`}
                      onClick={() => toggleAnswered(q.i)}
                      title="Toggle answered status"
                    >
                      {isAnswered ? "Answered" : "Pending"}
                    </button>
                  </div>
                  {editingIdx === q.i ? (
                    <div className="q-edit-row" style={{ marginTop: "6px", display: "flex", gap: "8px", alignItems: "center" }}>
                      <input
                        className="input"
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        aria-label="Edit clarification question"
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!draftText.trim()}
                        onClick={() => {
                          onEditQuestion?.(q.i, draftText.trim());
                          setEditingIdx(null);
                          toast("Question updated");
                        }}
                      >
                        Save
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingIdx(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <p>{q.question}</p>
                  )}
                  <span className="q-reason">{PRIORITY_REASON[q.priority]}</span>
                </div>
                {onEditQuestion && editingIdx !== q.i && (
                  <button
                    className="btn btn-icon btn-sm"
                    onClick={() => {
                      setEditingIdx(q.i);
                      setDraftText(q.question);
                    }}
                    aria-label="Edit this question"
                    title="Edit"
                  >
                    <Icon name="edit" size={15} />
                  </button>
                )}
                <button className="btn btn-icon btn-sm" onClick={() => copy(q.question, "Question copied")} aria-label="Copy this question" title="Copy">
                  <Icon name="copy" size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <aside className="preview" aria-labelledby="message-title">
        <header className="section-head">
          <div>
            <h3 id="message-title">Message to send</h3>
            <p>{selected.size} question{selected.size === 1 ? "" : "s"} selected. Edit the wording before you copy.</p>
          </div>
        </header>
        <textarea
          className="textarea message-box"
          rows={14}
          value={message}
          onChange={(e) => setEdit({ key: selectionKey, text: e.target.value })}
          placeholder="Select at least one question to build the message."
          aria-label="Message to the client"
        />
        <div className="actions">
          <button className="btn btn-primary" onClick={() => copy(message, "Message copied")} disabled={!message.trim()}>
            <Icon name="copy" /> Copy message
          </button>
        </div>
      </aside>
    </div>
  );
}
