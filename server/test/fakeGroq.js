// A tiny fake of the Groq chat completions API, used ONLY by the tests.
// It lets us run the real groq-sdk code path without a network or API key.
import http from "node:http";

export function startFakeGroq() {
  const state = {
    requests: [], // every request body the server received
    paths: [], // and the path each one was sent to
    // test sets this: (body, callNumber) => { text } | { status, error, code, headers }
    handler: () => ({ text: "{}" }),
  };

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let body = {};
      try { body = JSON.parse(raw); } catch { /* ignore */ }
      state.requests.push(body);
      state.paths.push(req.url);

      const out = state.handler(body, state.requests.length);
      if (out.status && out.status >= 400) {
        res.writeHead(out.status, { "Content-Type": "application/json", ...out.headers });
        res.end(JSON.stringify({ error: { message: out.error || "fake error", type: "fake", code: out.code } }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-fake",
          object: "chat.completion",
          model: body.model,
          choices: [{ index: 0, message: { role: "assistant", content: out.text }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        })
      );
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}`, state, close: () => server.close() });
    });
  });
}
