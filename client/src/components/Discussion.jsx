export default function Discussion({ messages }) {
  if (!messages.length) return <p>No comments yet.</p>;
  return (
    <ul style={{ display: "grid", gap: 8 }}>
      {messages.map((m, i) => (
        <li key={i}>
          <strong>{m.author}</strong> ({m.role}), {new Date(m.at).toLocaleString()}, version {m.version}
          <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>
        </li>
      ))}
    </ul>
  );
}
