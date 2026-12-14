// Word-level diff (longest common subsequence): [{ type: "same" | "added" | "removed", text }]
export function diffWords(a, b) {
  const x = a.split(/\s+/).filter(Boolean);
  const y = b.split(/\s+/).filter(Boolean);
  const L = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < x.length || j < y.length; ) {
    if (x[i] !== undefined && x[i] === y[j]) out.push({ type: "same", text: x[i++] }), j++;
    else if (i < x.length && (j >= y.length || L[i + 1][j] >= L[i][j + 1])) out.push({ type: "removed", text: x[i++] });
    else out.push({ type: "added", text: y[j++] });
  }
  return out;
}
