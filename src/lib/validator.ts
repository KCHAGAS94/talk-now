/**
 * Smart answer checker for the "Escrita Exata" exercise.
 * Ignores case, extra spaces, curly vs. straight apostrophes and surrounding
 * punctuation, then aligns the typed words with the expected ones so the UI
 * can show what was right, what was misspelled (letter by letter), what is
 * missing and what was typed in excess.
 */

export type Op<T> = { kind: 'same'; a: T; b: T } | { kind: 'del'; a: T } | { kind: 'ins'; b: T };

/** Longest-common-subsequence alignment of two sequences. */
export function align<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): Op<T>[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = eq(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: Op<T>[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (eq(a[i], b[j])) {
      ops.push({ kind: 'same', a: a[i], b: b[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: 'del', a: a[i++] });
    } else {
      ops.push({ kind: 'ins', b: b[j++] });
    }
  }
  while (i < n) ops.push({ kind: 'del', a: a[i++] });
  while (j < m) ops.push({ kind: 'ins', b: b[j++] });
  return ops;
}

export function normalizeWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
}

export function tokenize(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => normalizeWord(w).length > 0);
}

/** One character of a misspelled word: `ok` when it matches the expected spelling. */
export type CharMark = { ch: string; ok: boolean };

export type Segment =
  | { type: 'ok'; expected: string }
  | { type: 'typo'; expected: string; typed: string; typedChars: CharMark[]; expectedChars: CharMark[] }
  | { type: 'missing'; expected: string }
  | { type: 'extra'; typed: string };

function charMarks(expected: string, typed: string): { typedChars: CharMark[]; expectedChars: CharMark[] } {
  const ops = align([...normalizeWord(expected)], [...normalizeWord(typed)], (x, y) => x === y);
  const typedChars: CharMark[] = [];
  const expectedChars: CharMark[] = [];
  for (const op of ops) {
    if (op.kind === 'same') {
      typedChars.push({ ch: op.b, ok: true });
      expectedChars.push({ ch: op.a, ok: true });
    } else if (op.kind === 'del') {
      expectedChars.push({ ch: op.a, ok: false });
    } else {
      typedChars.push({ ch: op.b, ok: false });
    }
  }
  return { typedChars, expectedChars };
}

export type CheckResult = { correct: boolean; segments: Segment[]; score: number };

export function checkAnswer(expectedText: string, typedText: string): CheckResult {
  const expected = tokenize(expectedText);
  const typed = tokenize(typedText);
  const ops = align(expected, typed, (x, y) => normalizeWord(x) === normalizeWord(y));

  const segments: Segment[] = [];
  let dels: string[] = [];
  let ins: string[] = [];

  // A run of deleted + inserted words between two matches is paired up in
  // order: each pair is a misspelling, leftovers are missing / extra words.
  const flush = () => {
    const pairs = Math.min(dels.length, ins.length);
    for (let k = 0; k < pairs; k++) {
      segments.push({ type: 'typo', expected: dels[k], typed: ins[k], ...charMarks(dels[k], ins[k]) });
    }
    for (const w of dels.slice(pairs)) segments.push({ type: 'missing', expected: w });
    for (const w of ins.slice(pairs)) segments.push({ type: 'extra', typed: w });
    dels = [];
    ins = [];
  };

  for (const op of ops) {
    if (op.kind === 'same') {
      flush();
      segments.push({ type: 'ok', expected: op.a });
    } else if (op.kind === 'del') {
      dels.push(op.a);
    } else {
      ins.push(op.b);
    }
  }
  flush();

  const okCount = segments.filter((s) => s.type === 'ok').length;
  const correct = segments.every((s) => s.type === 'ok') && expected.length > 0;
  // Extra typed words lower the score too, so a wrong answer never shows 100%.
  const total = Math.max(expected.length, segments.length);
  return { correct, segments, score: total ? okCount / total : 0 };
}
