import 'react-native-url-polyfill/auto';

import Anthropic from '@anthropic-ai/sdk';

import { getMeta, setMeta } from './db';

// The key lives only on this device (meta table): never in the code, the repo or the APK.
const KEY_META = 'anthropicKey';
const CACHE_META = 'aiTips';

export async function getAiKey(): Promise<string> {
  return (await getMeta(KEY_META)) ?? '';
}

export async function saveAiKey(key: string): Promise<void> {
  await setMeta(KEY_META, key.trim());
}

// Short and fixed: the fewer input tokens per tip, the cheaper.
const SYSTEM =
  'Você é um professor de pronúncia de inglês para brasileiros. Recebe a frase correta e o que o reconhecedor de voz entendeu. ' +
  'Responda em português, no máximo 2 frases curtas: qual palavra/som saiu errado e como corrigir, com a pronúncia escrita do jeito brasileiro entre parênteses. ' +
  'Se a diferença for só de escrita (ex.: "8" e "eight"), diga que a pronúncia está certa. Sem saudação, sem markdown.';

/** Tips already asked, by "phrase|heard": asking again costs no tokens. */
async function loadCache(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await getMeta(CACHE_META)) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * One call to Claude with the settings that keep it cheap: low effort (little thinking),
 * short answers asked for in the prompt. If the model declines, the API retries on a
 * fallback model inside the same call.
 */
async function ask(
  params: Pick<Anthropic.Beta.MessageCreateParamsNonStreaming, 'system' | 'messages' | 'cache_control'>,
  format?: Anthropic.Beta.BetaJSONOutputFormat,
): Promise<string> {
  const apiKey = await getAiKey();
  if (!apiKey) throw new Error('Cole sua chave da IA em Progresso → IA.');

  const client = new Anthropic({ apiKey, maxRetries: 1 });
  let res: Anthropic.Beta.BetaMessage;
  try {
    res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 1024,
      output_config: { effort: 'low', ...(format ? { format } : {}) },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      ...params,
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Chave da IA inválida. Confira em Progresso → IA.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Muitos pedidos agora. Tente de novo em instantes.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Sem internet para falar com a IA.');
    if (e instanceof Anthropic.APIError) throw new Error(`Erro da IA (${e.status ?? '?'}).`);
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error('A IA não respondeu essa mensagem.');

  const text = res.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!text) throw new Error('A IA não respondeu. Tente de novo.');
  return text;
}

// ---------- AI teacher (Conversa) ----------

export const TEACHER_GREETING = "Hi! I'm your English teacher. Let's practice with the phrases you already learned. How are you today?";
export const TEACHER_GREETING_PT = 'Oi! Eu sou seu professor de inglês. Vamos praticar com as frases que você já aprendeu. Como você está hoje?';

export type TeacherTurn = { role: 'user' | 'assistant'; text: string };
export type TeacherReply = { reply: string; fix: string };

const TEACHER_FORMAT: Anthropic.Beta.BetaJSONOutputFormat = {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: { fix: { type: 'string' }, reply: { type: 'string' } },
    required: ['fix', 'reply'],
    additionalProperties: false,
  },
};

// Older turns are dropped: each call pays for every message it sends.
const MAX_TURNS = 10;
const MAX_VOCAB = 150;

function teacherSystem(where: string, learned: string[]): string {
  return (
    `Você é o professor de inglês de um aluno brasileiro iniciante (${where}). ` +
    'Converse em inglês simples: no máximo 2 frases curtas em "reply", sempre terminando com uma pergunta. ' +
    'Monte suas frases principalmente com as frases e palavras que o aluno já aprendeu (lista abaixo), recombinando-as em frases novas para ele praticar. ' +
    'A mensagem do aluno vem do reconhecimento de voz: ignore pontuação e maiúsculas. ' +
    'Se ela tiver erro de gramática, palavra errada ou soar pouco natural, escreva em "fix", em português e curto: a frase certa em inglês e o porquê. Se estiver certa, "fix" vazio. ' +
    'Se o aluno falar em português ou pedir ajuda, oriente em "fix" e continue a conversa em inglês em "reply".\n' +
    `Frases aprendidas:\n${learned.slice(-MAX_VOCAB).join('\n')}`
  );
}

/** The teacher's next message, plus a correction (in Portuguese) of the student's last one. */
export async function teacherReply(history: TeacherTurn[], where: string, learned: string[]): Promise<TeacherReply> {
  let turns = history.slice(-MAX_TURNS);
  // The API needs the conversation to start with the student.
  while (turns.length && turns[0].role !== 'user') turns = turns.slice(1);
  const raw = await ask(
    {
      // Same system prompt every turn, so the cache serves it (and the earlier turns) at a fraction of the price.
      system: teacherSystem(where, learned),
      cache_control: { type: 'ephemeral' },
      messages: turns.map((t) => ({ role: t.role, content: t.text })),
    },
    TEACHER_FORMAT,
  );
  try {
    const out = JSON.parse(raw) as TeacherReply;
    return { reply: out.reply.trim(), fix: out.fix.trim() };
  } catch {
    return { reply: raw, fix: '' };
  }
}

// ---------- pronunciation tip ("Você disse") ----------

export async function pronunciationTip(english: string, heard: string): Promise<string> {
  const id = `${english.trim().toLowerCase()}|${heard.trim().toLowerCase()}`;
  const cache = await loadCache();
  if (cache[id]) return cache[id];

  const tip = await ask({ system: SYSTEM, messages: [{ role: 'user', content: `Correta: ${english}\nEntendido: ${heard}` }] });

  cache[id] = tip;
  // Keep the cache small: only the latest 200 tips.
  const entries = Object.entries(cache).slice(-200);
  await setMeta(CACHE_META, JSON.stringify(Object.fromEntries(entries)));
  return tip;
}
