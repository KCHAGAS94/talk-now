// Turns the user's learned phrases into conversation material for Loop (no AI):
//  - questions: "I clean the house on Saturdays" -> "Do you clean the house on Saturdays?"
//  - matching: finds the learned phrase that shares the most words with what the user said.
// Everything comes from reviewed phrases, so the English stays correct.

export type VocabItem = {
  english: string;
  /** Course day / block, shown as the source ("Dia 5"). */
  category: string;
  /** Question built from the phrase, when it can be safely transformed. */
  question?: string;
  /** The phrase as Loop's own answer ("and you?"), for first-person statements. */
  mine?: string;
  stems: Set<string>;
};

export type VocabMatch = VocabItem & {
  /** True when the user basically said the learned phrase itself. */
  same: boolean;
};

const STOP = new Set(
  (
    "i you he she it we they me my your his her its our their mine yours a an the to of in on at for and or but " +
    "is are am be was were been being do does did done have has had will would can could should must may might " +
    "not no yes don't doesn't didn't i'm you're it's that's there's what where when why how who which this that these those " +
    'there here so very too also just really with from by about as up out if then than all some any every each ' +
    'like get got go going ok okay good well oh hi hello please thanks thank ' +
    // Too generic to say two sentences are about the same thing.
    'day days time today tonight nice thing things lot people want make take'
  ).split(' '),
);

/** Small talk Loop already asks on its own: not repeated from the learned phrases. */
const LOOP_ASKS = /^(where are you from|how are you( doing)?|what do you do( for a living)?|what('s| is) your name)\?$/i;

const STATIVE_OR_MODAL = new Set([
  'would', 'should', 'could', 'must', 'might', 'may', 'was', 'had', 'did', 'went', 'got', 'made', 'said', 'saw',
  'came', 'took', 'ate', 'bought', 'thought', 'told', 'felt', 'left', 'met', 'paid', 'ran', 'sat', 'slept',
  'spent', 'stood', 'understood', 'woke', 'wrote', 'drank', 'drove', 'forgot', 'gave', 'knew', 'lost', 'read',
  'think', 'guess', 'mean', 'hope', 'wish', 'agree', 'hate', 'used',
]);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .split(' ')
    .filter(Boolean);
}

function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

export function contentStems(s: string): Set<string> {
  return new Set(
    words(s)
      .filter((w) => !STOP.has(w) && w.length > 2)
      .map(stem),
  );
}

const REFLECT: Record<string, string> = { my: 'your', me: 'you', mine: 'yours', myself: 'yourself', i: 'you', "i'm": "you're", am: 'are' };

/** "my keys and me" -> "your keys and you" (only first-person words; others unchanged). */
function reflectRest(rest: string): string {
  return rest
    .split(' ')
    .map((w) => REFLECT[w.toLowerCase()] ?? w)
    .join(' ');
}

function clean(english: string): string {
  return english.trim().replace(/\s+/g, ' ').replace(/[.!]+$/, '');
}

/** Builds a yes/no question from a first-person statement, or returns undefined when unsure. */
export function toQuestion(english: string): string | undefined {
  const s = clean(english);
  // "I'm fine, thanks" can't become a question by swapping words.
  if (s.includes(',') || LOOP_ASKS.test(s)) return undefined;
  if (s.endsWith('?')) {
    // Real questions to "you" work as they are; "Can you open…?" is a request, not a question.
    return /^(do|are|have|did|is|what|where|when|how|who|which|would you like) /i.test(s) && /\byou\b/i.test(s) && !/^(can|could|would) you\b/i.test(s)
      ? s
      : undefined;
  }
  if (s.split(' ').length > 12 || /\byou\b/i.test(s.slice(2))) return undefined;

  const ask = (head: string, rest: string) => `${head} ${reflectRest(rest)}?`;
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^I(?:'m| am) (.+)$/i))) return ask('Are you', m[1]);
  if ((m = s.match(/^I can (.+)$/i))) return ask('Can you', m[1]);
  if ((m = s.match(/^I(?:'ll| will) (.+)$/i))) return ask('Will you', m[1]);
  if ((m = s.match(/^I(?: don't| do not) (.+)$/i))) return ask('Do you', m[1]);
  if ((m = s.match(/^I (usually|always|often|sometimes) (\w+)(.*)$/i))) {
    if (STATIVE_OR_MODAL.has(m[2].toLowerCase())) return undefined;
    return ask(`Do you ${m[1].toLowerCase()}`, `${m[2]}${m[3]}`);
  }
  if ((m = s.match(/^I (\w+)(.*)$/i))) {
    const verb = m[1].toLowerCase();
    // Past tense and modals need other transformations: skip them to stay correct.
    if (STATIVE_OR_MODAL.has(verb) || verb.endsWith('ed') || verb === 'never') return undefined;
    return ask('Do you', `${m[1]}${m[2]}`);
  }
  return undefined;
}

export function buildVocab(phrases: { english: string; category: string }[]): VocabItem[] {
  return phrases.map((p) => {
    const english = p.english.trim();
    const firstPerson = /^I\b/.test(english) && !english.endsWith('?');
    return {
      english,
      category: p.category,
      question: toQuestion(english),
      mine: firstPerson ? english.replace(/[.!]*$/, '') : undefined,
      stems: contentStems(english),
    };
  });
}

/** The learned phrase closest to what the user said (at least one meaningful word in common). */
export function matchVocab(input: string, vocab: VocabItem[], recentlyUsed: string[]): VocabMatch | undefined {
  const said = contentStems(input);
  if (!said.size) return undefined;
  let best: VocabItem | undefined;
  let bestScore = 0;
  for (const item of vocab) {
    if (!item.stems.size) continue;
    let common = 0;
    for (const w of said) if (item.stems.has(w)) common++;
    if (!common) continue;
    // Prefer phrases not used lately, then the closest ones.
    const score = common / Math.sqrt(item.stems.size) - (recentlyUsed.includes(item.english) ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  if (!best) return undefined;
  let common = 0;
  for (const w of best.stems) if (said.has(w)) common++;
  return { ...best, same: common / best.stems.size >= 0.75 };
}

/** A question from the learned phrases that was not asked yet, favoring the most recent lessons. */
export function nextVocabQuestion(vocab: VocabItem[], used: string[]): VocabItem | undefined {
  const candidates = vocab.filter((v) => v.question && !used.includes(v.english));
  if (!candidates.length) return undefined;
  const recent = candidates.slice(-15);
  return recent[Math.floor(Math.random() * recent.length)];
}
