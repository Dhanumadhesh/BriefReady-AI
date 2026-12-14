import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icons";
import { askQuestion } from "../api";
import { MAX_QUESTION_LENGTH } from "../config";
import { KEYS, load, save } from "../lib/storage";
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

// Project-aware assistant: speak or type a question, get an answer grounded in THIS project.
export default function VoiceAssistant({ open, onClose, requestText, analysis }) {
  const toast = useToast();
  const [lang, setLang] = useState(defaultLang);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]); // { id, role, text }
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const [readAloud, setReadAloud] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const nextId = useRef(1);

  const speech = useSpeechRecognition({
    lang,
    onFinal: (text) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)), // editable before sending
  });
  const voice = useSpeechSynthesis(lang);

  // Keep the newest message in view
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  // Focus the box when the panel opens; close on Escape
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const { stop: stopListening } = speech;
  const { stop: stopSpeaking } = voice;
  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
    }
  }, [open, stopListening, stopSpeaking]);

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
      const { answer } = await askQuestion({ question, requestText, analysis, history });
      const reply = { id: nextId.current++, role: "assistant", text: answer };
      setMessages((list) => [...list, reply]);
      if (readAloud) voice.speak(answer, reply.id);
    } catch (err) {
      setError(err.message);
      setInput(question); // give the question back so it can be sent again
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
    <aside className={`assistant ${open ? "is-open" : ""}`} aria-label="Project assistant" aria-hidden={!open} inert={!open}>
      <header className="assistant-head">
        <div>
          <h3>Project assistant</h3>
          <p>Answers only from this project. It says so when something is missing.</p>
        </div>
        <button className="btn btn-icon" onClick={onClose} aria-label="Close assistant"><Icon name="x" /></button>
      </header>

      <div className="assistant-options">
        <label className="select">
          <span>Voice language</span>
          <select value={lang} onChange={(e) => { setLang(e.target.value); save(KEYS.lang, e.target.value); }}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
        {voice.supported && (
          <label className="switch">
            <input type="checkbox" checked={readAloud} onChange={(e) => { setReadAloud(e.target.checked); if (!e.target.checked) voice.stop(); }} />
            <span>Read answers aloud</span>
          </label>
        )}
      </div>

      <div className="messages" ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <div className="assistant-empty">
            <p>Ask about this project by voice or text. For example:</p>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="chip" onClick={() => ask(s)} disabled={thinking}>{s}</button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`bubble bubble-${m.role}`}>
            <p>{m.text}</p>
            {m.role === "assistant" && (
              <div className="bubble-actions">
                {voice.supported &&
                  (voice.speakingId === m.id ? (
                    <button className="btn btn-ghost btn-sm" onClick={voice.stop}><Icon name="stop" size={14} /> Stop</button>
                  ) : (
                    <button className="btn btn-ghost btn-sm" onClick={() => voice.speak(m.text, m.id)}><Icon name="volume" size={14} /> Speak</button>
                  ))}
                <button className="btn btn-ghost btn-sm" onClick={async () => toast((await copyText(m.text)) ? "Answer copied" : "Could not copy")}>
                  <Icon name="copy" size={14} /> Copy
                </button>
              </div>
            )}
          </div>
        ))}

        {thinking && (
          <div className="bubble bubble-assistant" aria-label="The assistant is thinking">
            <span className="dots"><i /><i /><i /></span>
          </div>
        )}
      </div>

      {(error || speech.error) && <p className="assistant-error" role="alert">{error || speech.error}</p>}
      {!speech.supported && (
        <p className="assistant-note">Voice input isn&rsquo;t available in this browser (Chrome or Edge work best). You can still type your question.</p>
      )}

      {messages.length > 0 && !thinking && (
        <div className="quick" role="group" aria-label="Suggested follow-up questions">
          {SUGGESTIONS.filter((q) => !messages.some((m) => m.role === "user" && m.text === q))
            .slice(0, 3)
            .map((q) => (
              <button key={q} className="chip chip-sm" onClick={() => ask(q)}>{q}</button>
            ))}
        </div>
      )}

      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        {speech.listening && <p className="listening"><span className="pulse" /> Listening. Speak your question, then edit it below if needed.</p>}
        <textarea
          ref={inputRef}
          className="textarea"
          rows={2}
          value={shownInput}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input); }
          }}
          placeholder={speech.supported ? "Type, or press the microphone and speak" : "Type your question"}
          aria-label="Your question"
          maxLength={MAX_QUESTION_LENGTH + 100}
        />
        <div className="composer-row">
          {speech.supported && (
            <button
              type="button"
              className={`btn btn-mic ${speech.listening ? "is-listening" : ""}`}
              onClick={toggleMic}
              aria-pressed={speech.listening}
              aria-label={speech.listening ? "Stop listening" : "Start voice input"}
            >
              <Icon name={speech.listening ? "stop" : "mic"} size={20} />
            </button>
          )}
          <button className="btn btn-primary composer-send" type="submit" disabled={!input.trim() || thinking}>
            <Icon name="send" size={16} /> Ask
          </button>
          {messages.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMessages([]); voice.stop(); setError(""); }}>
              Clear
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
