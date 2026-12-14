import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icons";
import { askQuestion } from "../api";
import { MAX_QUESTION_LENGTH } from "../config";
import { KEYS, getSessionTitle, load, save } from "../lib/storage";
import { copyText } from "../lib/export";
import { useToast } from "../hooks/toast-context";
import { useSpeechRecognition, useSpeechSynthesis } from "../hooks/useSpeech";

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-IN", label: "English (India)" },
];

const SUGGESTIONS = [
  "What information is missing from this project?",
  "What should I ask the client first?",
  "Which requirements are confirmed?",
  "Which terms are vague?",
  "Summarise this project in two sentences.",
];

function defaultLang() {
  const saved = load(KEYS.lang, null);
  if (LANGUAGES.some((l) => l.code === saved)) return saved;
  const nav = typeof navigator !== "undefined" ? navigator.language : "";
  return LANGUAGES.find((l) => l.code === nav)?.code || "en-US";
}

export default function AssistantPage({ projects, activeSession, onSelectProject }) {
  const toast = useToast();
  const session = activeSession || projects[0] || null;
  const [lang, setLang] = useState(defaultLang);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const [readAloud, setReadAloud] = useState(false);
  const listRef = useRef(null);
  const nextId = useRef(1);

  const speech = useSpeechRecognition({
    lang,
    onFinal: (text) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)),
  });
  const voice = useSpeechSynthesis(lang);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  if (!session) {
    return (
      <div className="page-stack">
        <header className="page-head">
          <div>
            <h1>AI Voice Assistant</h1>
            <p>Ask spoken or typed questions grounded strictly in your project&rsquo;s requirements.</p>
          </div>
        </header>
        <section className="empty-card">
          <div className="empty-icon"><Icon name="mic" size={28} /></div>
          <h2>No project selected</h2>
          <p>Analyze a client request first so the assistant has verified project context to answer from. Use New Analysis at the top to begin.</p>
        </section>
      </div>
    );
  }

  const analysisContext = {
    ...session.analysis,
    project_brief: session.brief,
    checklist: session.checklist.map((c) => c.text),
    ...(session.contradictions?.items?.length ? { contradictions: session.contradictions.items } : {}),
    ...(session.acceptance?.items?.length ? { acceptance_criteria: session.acceptance.items } : {}),
  };

  async function ask(text) {
    const question = text.trim();
    if (!question || thinking) return;
    if (question.length > MAX_QUESTION_LENGTH) {
      setError(`Please keep your question under ${MAX_QUESTION_LENGTH} characters.`);
      return;
    }

    speech.stop();
    voice.stop();
    setError("");
    setInput("");

    const history = messages.map((m) => ({ role: m.role, text: m.text }));
    const userMessage = { id: nextId.current++, role: "user", text: question };
    setMessages((list) => [...list, userMessage]);
    setThinking(true);

    try {
      const { answer } = await askQuestion({
        question,
        requestText: session.requestText,
        analysis: analysisContext,
        history,
      });
      const reply = { id: nextId.current++, role: "assistant", text: answer };
      setMessages((list) => [...list, reply]);
      if (readAloud) voice.speak(answer, reply.id);
    } catch (err) {
      setError(err.message);
      setInput(question);
    } finally {
      setThinking(false);
    }
  }

  function toggleMic() {
    if (speech.listening) speech.stop();
    else {
      voice.stop();
      speech.start();
    }
  }

  const shownInput = speech.listening && speech.interim ? `${input} ${speech.interim}`.trim() : input;

  return (
    <div className="page-stack">
      <header className="page-head">
        <div>
          <h1>AI Voice Assistant</h1>
          <p>Project-aware Q&amp;A grounded in client quotes and your latest brief edits.</p>
        </div>
        {projects.length > 0 && (
          <div className="page-head-actions">
            <select
              className="select-input"
              value={session.id}
              onChange={(e) => {
                const found = projects.find((p) => p.id === e.target.value);
                if (found) {
                  onSelectProject(found);
                  setMessages([]);
                  setError("");
                }
              }}
              aria-label="Select project context"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{getSessionTitle(p)}</option>
              ))}
            </select>
            <Link className="btn btn-secondary" to={`/workspace/${session.id}`}>
              Open Workspace
            </Link>
          </div>
        )}
      </header>

      <section className="panel assistant-page-card">
        <div className="assistant-options assistant-page-opts">
          <label className="select">
            <span>Language</span>
            <select
              value={lang}
              onChange={(e) => {
                setLang(e.target.value);
                save(KEYS.lang, e.target.value);
              }}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </label>
          {voice.supported && (
            <label className="switch">
              <input
                type="checkbox"
                checked={readAloud}
                onChange={(e) => {
                  setReadAloud(e.target.checked);
                  if (!e.target.checked) voice.stop();
                }}
              />
              <span>Read answers aloud</span>
            </label>
          )}
        </div>

        <div className="messages assistant-page-messages" ref={listRef}>
          {messages.length === 0 ? (
            <div className="assistant-empty">
              <p>Ask anything about <strong>{getSessionTitle(session)}</strong>. Try a quick prompt:</p>
              <div className="suggestions">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className="chip" onClick={() => ask(s)} disabled={thinking}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`bubble bubble-${m.role}`}>
                <p>{m.text}</p>
                {m.role === "assistant" && (
                  <div className="bubble-actions">
                    {voice.supported && (
                      <button
                        type="button"
                        className="btn btn-icon btn-sm"
                        onClick={() => (voice.speakingId === m.id ? voice.stop() : voice.speak(m.text, m.id))}
                        aria-label={voice.speakingId === m.id ? "Stop reading" : "Read aloud"}
                      >
                        <Icon name={voice.speakingId === m.id ? "stop" : "volume"} size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      onClick={async () => toast((await copyText(m.text)) ? "Answer copied" : "Could not copy", "ok")}
                      aria-label="Copy answer"
                    >
                      <Icon name="copy" size={15} />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
          {thinking && (
            <div className="bubble bubble-assistant">
              <span className="dots" aria-label="Thinking"><i /><i /><i /></span>
            </div>
          )}
        </div>

        {(error || speech.error) && (
          <div className="assistant-error" role="alert">
            {error || speech.error}
          </div>
        )}
        {!speech.supported && (
          <p className="assistant-note">
            Voice recognition is unavailable in this browser (supported in Chrome and Edge). Typed questions work identically.
          </p>
        )}

        <div className="composer">
          {speech.listening && (
            <div className="listening">
              <span className="pulse" /> Listening… speak now, then review or send.
            </div>
          )}
          <textarea
            className="textarea"
            rows={2}
            value={shownInput}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(shownInput);
              }
            }}
            placeholder="Ask about missing requirements, confirmed scope, or client questions..."
            disabled={thinking}
          />
          <div className="composer-row">
            {speech.supported && (
              <button
                type="button"
                className={`btn btn-mic ${speech.listening ? "is-listening" : ""}`}
                onClick={toggleMic}
                aria-label={speech.listening ? "Stop listening" : "Start voice input"}
                title={speech.listening ? "Stop listening" : "Speak question"}
              >
                <Icon name={speech.listening ? "stop" : "mic"} size={20} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary composer-send"
              onClick={() => ask(shownInput)}
              disabled={thinking || !shownInput.trim()}
            >
              <Icon name="send" size={16} /> Send Question
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
