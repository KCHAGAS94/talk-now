import { getMeta, setMeta } from './db';
import { friendsConfigured, invokeFunction } from './friends';

// Claude is called by the Supabase Edge Function "ai-coach" (supabase/functions/ai-coach):
// the Anthropic key and the prompts stay on the server, never in the app.
const CACHE_META = 'aiTips';
// Name the function got in the Supabase dashboard (it can't be renamed there).
const AI_FUNCTION = 'dynamic-processor';

async function ask<T>(body: Record<string, unknown>): Promise<T> {
  if (!friendsConfigured) throw new Error('Servidor não configurado (src/config/supabase.ts).');
  // invokeFunction already turns failures into a message that says what went wrong.
  const out = await invokeFunction<T & { error?: string }>(AI_FUNCTION, body);
  if (out?.error) throw new Error(out.error);
  return out;
}

// ---------- AI teacher (Conversa) ----------

export const TEACHER_GREETING = "Hi! I'm your English teacher. Let's practice with the phrases you already learned. How are you today?";
export const TEACHER_GREETING_PT = 'Oi! Eu sou seu professor de inglês. Vamos praticar com as frases que você já aprendeu. Como você está hoje?';

export type TeacherTurn = { role: 'user' | 'assistant'; text: string };
export type TeacherReply = { reply: string; fix: string };

// Older turns are dropped: each call pays for every message it sends.
const MAX_TURNS = 10;
const MAX_VOCAB = 150;

/** The teacher's next message, plus a correction (in Portuguese) of the student's last one. */
export async function teacherReply(history: TeacherTurn[], where: string, learned: string[]): Promise<TeacherReply> {
  const out = await ask<TeacherReply>({
    kind: 'teacher',
    where,
    learned: learned.slice(-MAX_VOCAB),
    history: history.slice(-MAX_TURNS),
  });
  return { reply: out.reply ?? '', fix: out.fix ?? '' };
}

// ---------- word meanings in context (phrase form) ----------

export type WordMeaning = { w: string; pt: string };
const WORDS_META = 'aiWords';

/**
 * Meaning of each word of the phrase in this sentence ("table" next to "mesa" = "mesa", not "tabela").
 * One call per phrase + translation, then kept on the phone.
 */
export async function wordsInContext(english: string, portuguese: string): Promise<WordMeaning[]> {
  const id = `${english.trim().toLowerCase()}|${portuguese.trim().toLowerCase()}`;
  let cache: Record<string, WordMeaning[]> = {};
  try {
    cache = JSON.parse((await getMeta(WORDS_META)) ?? '{}') as Record<string, WordMeaning[]>;
  } catch {}
  if (cache[id]) return cache[id];

  const { words } = await ask<{ words: WordMeaning[] }>({ kind: 'words', english, portuguese });
  cache[id] = words;
  // Only the latest 500 phrases.
  await setMeta(WORDS_META, JSON.stringify(Object.fromEntries(Object.entries(cache).slice(-500))));
  return words;
}

// ---------- pronunciation tip ("Você disse") ----------

/** Tips already asked, by "phrase|heard": asking again costs no tokens. */
async function loadCache(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await getMeta(CACHE_META)) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export async function pronunciationTip(english: string, heard: string): Promise<string> {
  const id = `${english.trim().toLowerCase()}|${heard.trim().toLowerCase()}`;
  const cache = await loadCache();
  if (cache[id]) return cache[id];

  const { tip } = await ask<{ tip: string }>({ kind: 'tip', english, heard });

  cache[id] = tip;
  // Keep the cache small: only the latest 200 tips.
  const entries = Object.entries(cache).slice(-200);
  await setMeta(CACHE_META, JSON.stringify(Object.fromEntries(entries)));
  return tip;
}
