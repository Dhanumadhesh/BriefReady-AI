import { useCallback, useEffect, useRef, useState } from "react";

// Turns the browser's cryptic error codes into plain advice.
function describeSpeechError(code) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access is blocked. Allow it in the browser's address bar, or type your question instead.";
    case "no-speech":
      return "I didn't hear anything. Try again, or type your question.";
    case "audio-capture":
      return "No microphone was found. Connect one, or type your question.";
    case "network":
      return "Speech recognition needs an internet connection in this browser. Type your question instead.";
    case "aborted":
      return "";
    default:
      return "Voice input failed. You can type your question instead.";
  }
}

// ---------- Speech to text (Web Speech API) ----------
export function useSpeechRecognition({ lang, onFinal }) {
  const Recognition =
    typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;
  const supported = Boolean(Recognition);

  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const recognitionRef = useRef(null);
  const onFinalRef = useRef(onFinal);

  useEffect(() => {
    onFinalRef.current = onFinal;
  });

  const start = useCallback(() => {
    if (!Recognition) return;
    setError("");
    setInterim("");

    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.interimResults = true; // show words while the person is still speaking
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      setInterim(interimText);
      if (finalText.trim()) onFinalRef.current?.(finalText.trim());
    };
    recognition.onerror = (event) => setError(describeSpeechError(event.error));
    recognition.onend = () => {
      setListening(false);
      setInterim("");
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setError("Could not start the microphone. Please try again.");
    }
  }, [Recognition, lang]);

  const stop = useCallback(() => recognitionRef.current?.stop(), []);

  useEffect(() => () => recognitionRef.current?.abort?.(), []);

  return { supported, listening, interim, error, start, stop };
}

// ---------- Text to speech (Speech Synthesis API) ----------
export function useSpeechSynthesis(lang) {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [speakingId, setSpeakingId] = useState(null);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeakingId(null);
  }, [supported]);

  const speak = useCallback(
    (text, id) => {
      if (!supported || !text) return;
      window.speechSynthesis.cancel(); // never talk over ourselves
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 1;
      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => setSpeakingId(null);
      setSpeakingId(id);
      window.speechSynthesis.speak(utterance);
    },
    [supported, lang]
  );

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  return { supported, speakingId, speak, stop };
}
