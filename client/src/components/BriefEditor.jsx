import { Icon } from "./Icons";
import { TBC, briefToMarkdown, copyText, downloadText } from "../lib/export";
import { useToast } from "../hooks/toast-context";

// Editable list: one input per item, Enter adds a new row.
function ListEditor({ label, items, onChange, placeholder }) {
  const update = (i, value) => onChange(items.map((item, idx) => (idx === i ? value : item)));
  const remove = (i) => onChange(items.filter((_, idx) => idx !== i));
  const add = () => onChange([...items, ""]);

  return (
    <div className="field">
      <div className="field-head">
        <label className="field-label">{label}</label>
        {items.filter((s) => s.trim()).length === 0 && <span className="tbc">{TBC}</span>}
      </div>
      <ul className="list-editor">
        {items.map((item, i) => (
          <li key={i}>
            <input
              className="input"
              value={item}
              placeholder={placeholder}
              aria-label={`${label} ${i + 1}`}
              onChange={(e) => update(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); add(); }
              }}
              autoFocus={item === "" && i === items.length - 1 && items.length > 0}
            />
            <button className="btn btn-icon btn-sm" onClick={() => remove(i)} aria-label={`Remove ${label} ${i + 1}`}>
              <Icon name="x" size={15} />
            </button>
          </li>
        ))}
      </ul>
      <button className="btn btn-ghost btn-sm" onClick={add}><Icon name="plus" size={15} /> Add item</button>
    </div>
  );
}

function TextField({ label, value, onChange, multiline }) {
  const empty = !value.trim() || value.trim() === TBC;
  const Tag = multiline ? "textarea" : "input";
  return (
    <div className="field">
      <div className="field-head">
        <label className="field-label">{label}</label>
        {empty && <span className="tbc">{TBC}</span>}
      </div>
      <Tag
        className={multiline ? "textarea textarea-sm" : "input"}
        value={empty && value.trim() === TBC ? "" : value}
        placeholder={TBC}
        rows={multiline ? 3 : undefined}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      />
    </div>
  );
}

export default function BriefEditor({ brief, original, title = "", openItems = [], onTitleChange, onChange, onReset }) {
  const toast = useToast();
  const effectiveBrief = {
    ...brief,
    items_requiring_confirmation: brief.items_requiring_confirmation ?? openItems,
  };
  const markdown = briefToMarkdown(effectiveBrief, title);
  const set = (key) => (value) => onChange({ ...brief, [key]: value });

  async function handleCopy() {
    toast((await copyText(markdown)) ? "Brief copied" : "Could not copy. Select the text and copy it manually.", "ok");
  }

  return (
    <div className="split">
      <section className="editor" aria-labelledby="brief-title">
        <header className="section-head">
          <div>
            <h3 id="brief-title">Project brief</h3>
            <p>Drafted from confirmed information only. Missing details stay &ldquo;To be confirmed&rdquo;.</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onReset} disabled={JSON.stringify(brief) === JSON.stringify(original)}>
            <Icon name="refresh" size={15} /> Reset to AI draft
          </button>
        </header>

        {onTitleChange && (
          <div className="field">
            <div className="field-head">
              <label className="field-label" htmlFor="brief-project-title">Project title</label>
            </div>
            <input
              id="brief-project-title"
              className="input"
              value={title}
              placeholder="Untitled project"
              onChange={(e) => onTitleChange(e.target.value)}
            />
          </div>
        )}
        <TextField label="Overview" value={brief.overview ?? ""} onChange={set("overview")} multiline />
        <TextField label="Objective" value={brief.objective} onChange={set("objective")} multiline />
        <TextField label="Scope" value={brief.scope ?? ""} onChange={set("scope")} multiline />
        <TextField label="Target users" value={brief.target_users} onChange={set("target_users")} />
        <ListEditor label="Features" items={brief.features} onChange={set("features")} placeholder="e.g. Online pickup orders" />
        <ListEditor label="Functional requirements" items={brief.functional_requirements ?? []} onChange={set("functional_requirements")} placeholder="e.g. Customers can filter menu by dietary tags" />
        <ListEditor label="Non-functional requirements" items={brief.non_functional_requirements ?? []} onChange={set("non_functional_requirements")} placeholder="e.g. Mobile-responsive layout (only if stated)" />
        <ListEditor label="Deliverables" items={brief.deliverables} onChange={set("deliverables")} placeholder="e.g. Contact page with map" />
        <ListEditor label="Constraints" items={brief.constraints} onChange={set("constraints")} placeholder="e.g. Must use WordPress" />
        <TextField label="Timeline" value={brief.timeline} onChange={set("timeline")} />
        <ListEditor label="Assumptions (unconfirmed)" items={brief.assumptions ?? []} onChange={set("assumptions")} placeholder="e.g. Client will provide copy and logo" />
        <ListEditor label="Items requiring confirmation" items={effectiveBrief.items_requiring_confirmation} onChange={set("items_requiring_confirmation")} placeholder="e.g. Target launch date" />
      </section>

      <aside className="preview" aria-labelledby="preview-title">
        <header className="section-head">
          <div>
            <h3 id="preview-title">Ready to share</h3>
            <p>This is exactly what gets copied or downloaded.</p>
          </div>
        </header>
        <pre className="preview-text" tabIndex={0}>{markdown}</pre>
        <div className="actions">
          <button className="btn btn-primary" onClick={handleCopy}><Icon name="copy" /> Copy brief</button>
          <button className="btn btn-secondary" onClick={() => { downloadText("project-brief.md", markdown); toast("Downloaded project-brief.md"); }}>
            <Icon name="download" /> Download .md
          </button>
        </div>
      </aside>
    </div>
  );
}
