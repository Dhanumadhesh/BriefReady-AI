import { Fragment, useMemo, useState } from "react";
import { Icon } from "./Icons";
import AnnotatedRequest from "./AnnotatedRequest";
import Findings from "./Findings";
import BriefEditor from "./BriefEditor";
import Checklist from "./Checklist";
import Questions from "./Questions";
import VoiceAssistant from "./VoiceAssistant";
import Readiness, { ReadinessBadge } from "./Readiness";
import AcceptanceCriteria from "./AcceptanceCriteria";
import Scope from "./Scope";
import Changes from "./Changes";
import Timeline from "./Timeline";
import Collaboration from "./Collaboration";
import Traceability from "./Traceability";
import Contradictions from "./Contradictions";
import { useCriteria } from "../hooks/useCriteria";
import { useContradictions } from "../hooks/useContradictions";
import { countCriteria, isValidAcceptance } from "../lib/criteria";
import { conflictSignature, countOpenHigh, countUnresolved, isValidContradictions } from "../lib/contradictions";
import { buildFindings, clarityScore } from "../lib/findings";
import { computeReadiness } from "../lib/readiness";
import { briefToMarkdown, copyText } from "../lib/export";
import { getSessionTitle } from "../lib/storage";
import { useToast } from "../hooks/toast-context";

const TABS = [
  { id: "analysis", label: "Analysis", icon: "search" },
  { id: "brief", label: "Brief", icon: "file" },
  { id: "checklist", label: "Checklist", icon: "list-check" },
  { id: "contradictions", label: "Contradictions", icon: "alert-triangle" },
  { id: "criteria", label: "Acceptance Criteria", icon: "check-circle" },
  { id: "questions", label: "Questions", icon: "help-circle" },
  { id: "readiness", label: "Readiness", icon: "shield" },
  { id: "trace", label: "Traceability", icon: "list-check" },
  { id: "collab", label: "Client Collaboration", icon: "help-circle" },
  { id: "timeline", label: "Activity Timeline", icon: "file" },
  { id: "changes", label: "Changes & Risks", icon: "alert-triangle" },
  { id: "scope", label: "Scope & Requests", icon: "shield" },
];

export default function Workspace({ session, onUpdate, initialTab = "analysis" }) {
  const toast = useToast();
  const [tab, setTab] = useState(() => (TABS.some((t) => t.id === initialTab) ? initialTab : "analysis"));
  const [activeId, setActiveId] = useState(null);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const { analysis, requestText, meta } = session;
  // Older or imported projects may lack some brief fields
  const brief = useMemo(
    () => ({ objective: "", target_users: "", features: [], constraints: [], timeline: "", deliverables: [], ...session.brief }),
    [session.brief]
  );
  const checklist = useMemo(() => session.checklist || [], [session.checklist]);
  const projectTitle = getSessionTitle(session);
  const findings = useMemo(() => buildFindings(analysis, requestText), [analysis, requestText]);
  const clarity = clarityScore(analysis);
  // Ignore damaged saved data instead of crashing. Requests live here so they survive tab changes.
  const contradictions = isValidContradictions(session.contradictions) ? session.contradictions : null;
  const detection = useContradictions({ requestText, previous: contradictions, onUpdate });

  // Derived from the analysis and the user's contradiction statuses, so it is always recalculated.
  // Contradictions never change the score number, only whether the level can read "Ready".
  const openHigh = countOpenHigh(contradictions);
  const readiness = useMemo(
    () => computeReadiness(analysis, { checked: Boolean(contradictions), openHigh }),
    [analysis, contradictions, openHigh]
  );

  const acceptance = isValidAcceptance(session.acceptance) ? session.acceptance : null;
  const criteria = useCriteria({ requestText, analysis, contradictions, onUpdate });
  // Did the open contradictions change since the criteria were drafted?
  const criteriaOutdated = Boolean(acceptance) && (acceptance.conflictSig ?? "") !== conflictSignature(contradictions);

  // The assistant sees the CURRENT brief, checklist, contradictions, and acceptance criteria
  const assistantContext = useMemo(
    () => ({
      ...analysis,
      project_brief: brief,
      checklist: checklist.map((c) => c.text),
      ...(contradictions?.items?.length ? { contradictions: contradictions.items } : {}),
      ...(acceptance?.items?.length ? { acceptance_criteria: acceptance.items } : {}),
    }),
    [analysis, brief, checklist, contradictions, acceptance]
  );

  const openItems = useMemo(
    () => [
      ...analysis.missing.map((m) => m.decision),
      ...analysis.unclear.map((u) => `${u.requirement} (${u.why_unclear})`),
      ...analysis.vague_terms.map((v) => `Clarify "${v.term}"`),
    ],
    [analysis]
  );

  const counts = {
    analysis: findings.length,
    brief: null,
    checklist: `${checklist.filter((c) => c.done).length}/${checklist.length}`,
    contradictions: contradictions ? countUnresolved(contradictions) : null,
    criteria: acceptance ? countCriteria(acceptance) : null,
    trace: null,
    collab: null,
    timeline: null,
    changes: null,
    scope: null,
    questions: analysis.clarification_questions.length,
    readiness: readiness?.score ?? null,
  };

  return (
    <div className="workspace">
      <section className="summary" aria-label="Summary">
        <div className="summary-main">
          <h2>{projectTitle}</h2>
          <p className="verify">
            <Icon name="shield" size={16} />
            Every client quote was verified against the original message.
            {meta?.removedItems > 0 &&
              ` ${meta.removedItems} unsupported ${meta.removedItems === 1 ? "item was" : "items were"} removed automatically.`}
          </p>
        </div>

        <div className="clarity" title="Share of all findings that the client firmly confirmed. A simple count, not an AI score.">
          <div className="clarity-head">
            <span>Brief clarity</span>
            <strong>{clarity.percent}%</strong>
          </div>
          <div className="meter" role="img" aria-label={`${clarity.confirmed} of ${clarity.total} findings are confirmed`}>
            <div className="meter-fill" style={{ width: `${clarity.percent}%` }} />
          </div>
          <p>{clarity.confirmed} of {clarity.total} findings confirmed</p>
        </div>

        <ReadinessBadge readiness={readiness} onOpen={() => setTab("readiness")} />

        <button
          className="btn btn-secondary summary-export"
          onClick={async () => toast((await copyText(briefToMarkdown(brief, projectTitle))) ? "Brief copied" : "Could not copy")}
        >
          <Icon name="copy" /> Copy brief
        </button>
      </section>

      <nav className="tabs" role="tablist" aria-label="Sections">
        {TABS.map((t) => (
          <Fragment key={t.id}>
          {(t.id === "analysis" || t.id === "trace") && (
            <span className="tab-group" role="presentation">{t.id === "trace" ? "Delivery and approvals" : "Requirements"}</span>
          )}
          <button
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={`tab ${tab === t.id ? "is-on" : ""}`}
            onClick={() => setTab(t.id)}
          >
            <Icon name={t.icon} size={17} />
            {t.label}
            {counts[t.id] !== null && <span className="tab-count">{counts[t.id]}</span>}
          </button>
          </Fragment>
        ))}
      </nav>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tabpanel">
        {tab === "analysis" && (
          <div className="analysis">
            <section className="message-pane" aria-labelledby="message-heading">
              <header className="section-head">
                <div>
                  <h3 id="message-heading">Client message</h3>
                  <p>Click a highlight to see what it means.</p>
                </div>
              </header>
              <ul className="legend">
                <li><span className="swatch sw-confirmed" /> Confirmed</li>
                <li><span className="swatch sw-unclear" /> Unclear</li>
                <li><span className="swatch sw-vague" /> Vague</li>
              </ul>
              <AnnotatedRequest text={requestText} findings={findings} activeId={activeId} onSelect={setActiveId} />
              {analysis.missing.length > 0 && (
                <p className="message-note">
                  {analysis.missing.length} missing item{analysis.missing.length === 1 ? "" : "s"} can&rsquo;t be highlighted because the client never mentioned them.
                </p>
              )}
            </section>

            <Findings findings={findings} activeId={activeId} onSelect={setActiveId} />
          </div>
        )}

        {tab === "brief" && (
          <BriefEditor
            brief={brief}
            original={analysis.project_brief}
            title={session.title ?? projectTitle}
            openItems={openItems}
            onTitleChange={(nextTitle) => onUpdate({ title: nextTitle })}
            onChange={(next) => onUpdate({ brief: next })}
            onReset={() => onUpdate({ brief: analysis.project_brief })}
          />
        )}

        {tab === "checklist" && <Checklist items={checklist} onChange={(next) => onUpdate({ checklist: next })} />}

        {tab === "contradictions" && (
          <Contradictions
            requestText={requestText}
            contradictions={contradictions}
            loading={detection.loading}
            error={detection.error}
            onDetect={detection.detect}
            onCancel={detection.cancel}
            onChange={(next) => onUpdate({ contradictions: next })}
          />
        )}

        {tab === "criteria" && (
          <AcceptanceCriteria
            confirmed={analysis.confirmed}
            openConflicts={countUnresolved(contradictions)}
            outdated={criteriaOutdated}
            onShowContradictions={() => setTab("contradictions")}
            acceptance={acceptance}
            loading={criteria.loading}
            error={criteria.error}
            onGenerate={criteria.generate}
            onCancel={criteria.cancel}
            onChange={(next) => onUpdate({ acceptance: next })}
          />
        )}

        {tab === "trace" && (
          <Traceability projectId={session.id} brief={brief} acceptance={acceptance} onNavigate={setTab} />
        )}

        {tab === "collab" && <Collaboration projectId={session.id} />}

        {tab === "timeline" && <Timeline projectId={session.id} />}

        {tab === "changes" && <Changes projectId={session.id} />}

        {tab === "scope" && <Scope projectId={session.id} />}

        {tab === "questions" && (
          <Questions
            questions={analysis.clarification_questions}
            answered={session.answeredQuestions || []}
            onToggleAnswered={(idx) => {
              const prev = new Set(session.answeredQuestions || []);
              if (prev.has(idx)) prev.delete(idx);
              else prev.add(idx);
              onUpdate({ answeredQuestions: [...prev] });
            }}
            onEditQuestion={(idx, nextText) => {
              const updated = analysis.clarification_questions.map((q, i) =>
                i === idx ? { ...q, question: nextText } : q
              );
              onUpdate({ analysis: { ...analysis, clarification_questions: updated } });
            }}
          />
        )}

        {tab === "readiness" && <Readiness readiness={readiness} onShowQuestions={() => setTab("questions")} onShowContradictions={() => setTab("contradictions")} />}
      </div>

      <button
        className={`fab ${assistantOpen ? "is-hidden" : ""}`}
        onClick={() => setAssistantOpen(true)}
        aria-label="Open project assistant"
      >
        <Icon name="mic" size={20} /> Ask about this project
      </button>

      <VoiceAssistant
        key={session.id}
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        requestText={requestText}
        analysis={assistantContext}
      />
    </div>
  );
}
