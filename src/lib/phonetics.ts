// "Fonética à brasileira" for any English sentence, built from the phonetics
// already written for the course phrases: each phrase is split word by word
// ("I like pizza" / "Ái láik pít-sa"), so known words can be reused in new sentences.

import type { Phrase } from './types';

export type PhoneticDict = Map<string, string>;

const key = (w: string) => w.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z']/g, '');
const clean = (w: string) => w.replace(/[(),.!?;:"“”]/g, '');

// Common words that may not appear in the course yet.
const BASE: Record<string, string> = {
  i: 'Ái', you: 'iú', he: 'rí', she: 'shí', it: 'ít', we: 'uí', they: 'dhêi',
  a: 'ă', an: 'ăn', the: 'dhă', and: 'énd', or: 'ór', but: 'bât', to: 'tchu', of: 'óv',
  is: 'iz', are: 'ár', am: 'ém', was: 'uóz', be: 'bí', do: 'dú', does: 'dâz', not: 'nót',
  yes: 'iés', no: 'nôu', hi: 'rái', hello: 'rê-lôu', bye: 'bái', thanks: 'thénks', please: 'plíz',
  like: 'láik', love: 'lâv', want: 'uónt', need: 'níd', have: 'rév', go: 'gôu', eat: 'ít',
  my: 'mái', your: 'iór', this: 'dhis', that: 'dhét', what: 'uót', where: 'uér', how: 'ráu',
  good: 'gud', very: 'vé-ri', today: 'tchu-déi', now: 'náu', here: 'ríar', pizza: 'pít-sa',
};

/** Word → phonetic, learned from the user's phrases (their own spellings win over the built-in list). */
export function buildPhoneticDict(phrases: Pick<Phrase, 'english' | 'phonetic'>[]): PhoneticDict {
  const dict: PhoneticDict = new Map(Object.entries(BASE));
  for (const p of phrases) {
    if (!p.phonetic) continue;
    const en = p.english.trim().split(/\s+/);
    const ph = p.phonetic.trim().split(/\s+/);
    if (en.length !== ph.length) continue; // can't tell which part belongs to which word
    en.forEach((w, i) => {
      const k = key(w);
      const v = clean(ph[i]);
      if (k && v) dict.set(k, v.toLowerCase());
    });
  }
  return dict;
}

/**
 * Phonetic line for a sentence. Unknown words keep their English spelling.
 * Returns '' when no word is known (nothing useful to show).
 */
export function phoneticFor(text: string, dict: PhoneticDict): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let known = 0;
  const out = words.map((w) => {
    const ph = dict.get(key(w));
    if (!ph) return clean(w).toLowerCase();
    known++;
    return ph;
  });
  if (!known) return '';
  const line = out.join(' ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}
