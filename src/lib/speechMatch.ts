// Compares what the recognizer heard with the phrase, ignoring things that
// don't change the pronunciation: case, punctuation, contractions, digits and
// times ("8:00" = "eight o'clock"), and words written together or apart
// ("everyday" = "every day").

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function numberWords(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  return String(n);
}

const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan't\b/g, 'can not'],
  [/\bcannot\b/g, 'can not'],
  [/\bwon't\b/g, 'will not'],
  [/\blet's\b/g, 'let us'],
  [/n't\b/g, ' not'],
  [/'m\b/g, ' am'],
  [/'re\b/g, ' are'],
  [/'s\b/g, ' is'],
  [/'ll\b/g, ' will'],
  [/'ve\b/g, ' have'],
  [/'d\b/g, ' would'],
  [/\bgonna\b/g, 'going to'],
  [/\bwanna\b/g, 'want to'],
  [/\bok\b/g, 'okay'],
];

/** Lowercase words, with numbers, times and contractions spelled out. */
export function normalizeSpeech(text: string): string {
  let t = text.toLowerCase().replace(/[’`´]/g, "'");
  // Times: "8:00" -> "eight o'clock", "8:30" -> "eight thirty".
  t = t.replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h: string, min: string) =>
    Number(min) === 0 ? `${h} o'clock` : `${h} ${numberWords(Number(min))}`,
  );
  t = t.replace(/\b(\d{1,2}) ?(am|pm|a\.m\.|p\.m\.)/g, '$1');
  for (const [re, to] of CONTRACTIONS) t = t.replace(re, to);
  return t
    .replace(/\b\d+\b/g, (n) => numberWords(Number(n)))
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Words Brazilians often mix up, with a tip in Portuguese.
const CONFUSIONS: [string, string, string][] = [
  ['leave', 'live', '"leave" tem o i longo (líív); "live" é curto (lív).'],
  ['sheep', 'ship', '"sheep" tem o i longo (shíip); "ship" é curto.'],
  ['feel', 'fill', '"feel" tem o i longo (fíil); "fill" é curto.'],
  ['eat', 'it', '"eat" tem o i longo (íit); "it" é curto.'],
  ['heat', 'hit', '"heat" tem o i longo (ríit); "hit" é curto.'],
  ['sleep', 'slip', '"sleep" tem o i longo (slíip); "slip" é curto.'],
  ['seat', 'sit', '"seat" tem o i longo (síit); "sit" é curto.'],
  ['three', 'tree', '"three" começa com a língua entre os dentes (th).'],
  ['think', 'sink', '"think" começa com a língua entre os dentes (th).'],
  ['thank', 'tank', '"thank" começa com a língua entre os dentes (th).'],
  ['work', 'walk', '"work" soa como "uârk", com o r; "walk" soa como "uók".'],
  ['want', 'won\'t', '"want" é curto (uónt); "won\'t" soa como "uôunt".'],
  ['bed', 'bad', '"bed" tem o e fechado; "bad" abre bem a boca (béd × bæd).'],
  ['hear', 'here', 'Mesmo som: os dois soam "ríar".'],
];

export type WordMark = { text: string; ok: boolean };
export type SpeechCheck = { ok: boolean; words: WordMark[]; tip?: string; missing?: string[] };

/** Checks the user's speech against the phrase, word by word. */
export function checkSpeech(heard: string, phrase: string): SpeechCheck {
  const h = normalizeSpeech(heard);
  const p = normalizeSpeech(phrase);
  const shown = heard.trim().split(/\s+/).filter(Boolean);
  // Same sounds, possibly written together/apart ("everyday" = "every day").
  if (h && h.replace(/ /g, '') === p.replace(/ /g, '')) {
    return { ok: true, words: shown.map((text) => ({ text, ok: true })) };
  }

  const pWords = p.split(' ');
  const known = new Set(pWords);
  // Accept a word written together that the phrase has apart, and the other way round.
  for (let i = 0; i < pWords.length - 1; i++) known.add(pWords[i] + pWords[i + 1]);
  const words = shown.map((text) => {
    const parts = normalizeSpeech(text).split(' ').filter(Boolean);
    return { text, ok: parts.length > 0 && parts.every((w) => known.has(w)) };
  });

  const hSet = new Set(h.split(' '));
  const tip = CONFUSIONS.find(
    ([a, b]) => (known.has(a) && hSet.has(b) && !known.has(b)) || (known.has(b) && hSet.has(a) && !known.has(a)),
  )?.[2];

  // Words of the phrase that weren't said (shown with the phrase's own spelling).
  const hCompact = h.replace(/ /g, '');
  const missing = phrase
    .split(/\s+/)
    .filter((w) => {
      const parts = normalizeSpeech(w).split(' ').filter(Boolean);
      return parts.length > 0 && !parts.every((x) => hSet.has(x) || hCompact.includes(x));
    })
    .map((w) => w.replace(/[.,!?;:]+$/, ''));
  return { ok: false, words, tip, missing };
}

/** True when the user said the phrase. */
export function saidCorrectly(heard: string, phrase: string): boolean {
  return !!heard && checkSpeech(heard, phrase).ok;
}
