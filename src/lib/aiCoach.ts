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

export async function pronunciationTip(english: string, heard: string): Promise<string> {
  const id = `${english.trim().toLowerCase()}|${heard.trim().toLowerCase()}`;
  const cache = await loadCache();
  if (cache[id]) return cache[id];

  const apiKey = await getAiKey();
  if (!apiKey) throw new Error('Cole sua chave da IA em Progresso → IA.');

  const client = new Anthropic({ apiKey, maxRetries: 1 });
  let res: Anthropic.Beta.BetaMessage;
  try {
    res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 1024,
      // Low effort: a short tip needs little thinking, so fewer tokens are billed.
      output_config: { effort: 'low' },
      // If the model declines, the API retries on a fallback model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      messages: [{ role: 'user', content: `Correta: ${english}\nEntendido: ${heard}` }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Chave da IA inválida. Confira em Progresso → IA.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Muitos pedidos agora. Tente de novo em instantes.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Sem internet para falar com a IA.');
    if (e instanceof Anthropic.APIError) throw new Error(`Erro da IA (${e.status ?? '?'}).`);
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error('A IA não respondeu essa frase.');

  const tip = res.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!tip) throw new Error('A IA não mandou dica. Tente de novo.');

  cache[id] = tip;
  // Keep the cache small: only the latest 200 tips.
  const entries = Object.entries(cache).slice(-200);
  await setMeta(CACHE_META, JSON.stringify(Object.fromEntries(entries)));
  return tip;
}
