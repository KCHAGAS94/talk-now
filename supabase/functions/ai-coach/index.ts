// Supabase Edge Function (deployed as "dynamic-processor"): the only place that talks to the AI.
// Keys are Supabase secrets, so they never ship in the app. The prompts live here too:
// whoever calls this function only gets English-teacher answers.
//
// Which AI answers (Supabase → Edge Functions → Secrets, no redeploy needed to switch):
//   AI_PROVIDER = gemini | claude   (unset: gemini when GEMINI_API_KEY exists, otherwise claude)
//   GEMINI_API_KEY     Google AI Studio key
//   ANTHROPIC_API_KEY  Anthropic key
import Anthropic from 'npm:@anthropic-ai/sdk@^1.20.0';

const GEMINI_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const PROVIDER = (Deno.env.get('AI_PROVIDER') ?? (GEMINI_KEY ? 'gemini' : 'claude')).trim().toLowerCase();

// Cheapest stable Gemini model; minimal thinking keeps billed tokens low.
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const CLAUDE_MODEL = 'claude-opus-5-5';

const TIP_SYSTEM =
  'Você é um professor de pronúncia de inglês para brasileiros. Recebe a frase correta e o que o reconhecedor de voz entendeu. ' +
  'Responda em português, no máximo 2 frases curtas: qual palavra/som saiu errado e como corrigir, com a pronúncia escrita do jeito brasileiro entre parênteses. ' +
  'Se a diferença for só de escrita (ex.: "8" e "eight"), diga que a pronúncia está certa. Sem saudação, sem markdown.';

const WORDS_SYSTEM =
  'Recebe uma frase em inglês (1ª linha) e a tradução em português (2ª linha). ' +
  'Para cada palavra da frase em inglês, na ordem e sem repetir, dê o significado em português NESTA frase, de acordo com a tradução (ex.: "table" numa frase sobre chaves = "mesa"). ' +
  'Curto: 1 a 3 palavras. Artigo: os artigos em português que ele vira na tradução (ex.: "the" = "as / a"). ' +
  'Palavra sem equivalente na tradução: explique a função entre parênteses (ex.: "do" no início de pergunta = "(indica pergunta)"). ' +
  'Responda só com JSON: {"words": [{"w": "palavra em inglês, minúscula", "pt": "significado"}]}.';

function teacherSystem(where: string, learned: string[]): string {
  return (
    `Você é o professor de inglês de um aluno brasileiro iniciante (${where}). Seu foco é corrigir a fala dele. ` +
    'Responda só com JSON no formato {"fix": "...", "reply": "..."}. ' +
    'A mensagem do aluno vem do reconhecimento de voz (ele FALOU, não escreveu): ignore pontuação e maiúsculas; ' +
    'uma palavra estranha que soa parecida com a certa (ex.: "fight" no lugar de "fine") é erro de pronúncia. ' +
    'SE A FALA TIVER ERRO (gramática, palavra errada, pronúncia ou frase pouco natural): ' +
    '"fix" = em português e curto, a frase certa em inglês e o porquê (se for pronúncia, como falar, escrito do jeito brasileiro entre parênteses). ' +
    '"reply" = em inglês, peça para ele repetir a frase certa, ex.: "Almost! Say: I\'m fine, thanks." Não faça pergunta nova nem mude de assunto até ele acertar. ' +
    'SE A FALA ESTIVER CERTA: "fix" vazio; "reply" = elogie em 1 a 3 palavras e continue NO MESMO assunto com 1 pergunta curta. ' +
    'Só puxe um assunto novo quando o atual terminar naturalmente. ' +
    'Use inglês simples, no máximo 2 frases curtas em "reply", com as frases e palavras que o aluno já aprendeu (lista abaixo). ' +
    'Se o aluno falar em português ou pedir ajuda, ensine em "fix" como dizer em inglês e em "reply" peça para ele tentar dizer.\n' +
    `Frases aprendidas:\n${learned.join('\n')}`
  );
}

// Limits on what the app may send: each request stays small and cheap.
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const MAX_TURNS = 10;
const MAX_VOCAB = 150;

class UserError extends Error {}

type Turn = { role: 'user' | 'assistant'; content: string };
/** `json` = which JSON answer is expected (Claude enforces its schema; Gemini follows the prompt). */
type AskParams = { system: string; turns: Turn[]; json?: keyof typeof SCHEMAS };

const SCHEMAS = {
  teacher: {
    type: 'object',
    properties: { fix: { type: 'string' }, reply: { type: 'string' } },
    required: ['fix', 'reply'],
    additionalProperties: false,
  },
  words: {
    type: 'object',
    properties: {
      words: {
        type: 'array',
        items: {
          type: 'object',
          properties: { w: { type: 'string' }, pt: { type: 'string' } },
          required: ['w', 'pt'],
          additionalProperties: false,
        },
      },
    },
    required: ['words'],
    additionalProperties: false,
  },
};

// ---------- Gemini ----------

async function askGemini({ system, turns, json }: AskParams): Promise<string> {
  if (!GEMINI_KEY) throw new UserError('Falta o secret GEMINI_API_KEY no Supabase.');
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
      generationConfig: {
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingLevel: 'MINIMAL' },
        ...(json ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  };
  if (!res.ok) throw new UserError(`Erro da IA (${res.status}): ${data.error?.message ?? res.statusText}`);
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!text) throw new UserError('A IA não respondeu essa mensagem.');
  return text;
}

// ---------- Claude ----------

let claude: Anthropic | null = null;

/** Low effort, short answers; a declined request is retried on a fallback model in the same call. */
async function askClaude({ system, turns, json }: AskParams): Promise<string> {
  claude ??= new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY'), maxRetries: 1 });
  let res: Anthropic.Beta.BetaMessage;
  try {
    res = await claude.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 1024,
      output_config: {
        effort: 'low',
        ...(json ? { format: { type: 'json_schema' as const, schema: SCHEMAS[json] } } : {}),
      },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      // Teacher: same system prompt every turn, so the prompt cache serves it (and earlier turns) for less.
      ...(json === 'teacher' ? { cache_control: { type: 'ephemeral' as const } } : {}),
      messages: turns,
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new UserError('A chave da IA no servidor é inválida.');
    if (e instanceof Anthropic.RateLimitError) throw new UserError('Muitos pedidos agora. Tente de novo em instantes.');
    if (e instanceof Anthropic.APIError) {
      // Anthropic's own reason (e.g. "Your credit balance is too low").
      const err = e as { status?: number; message: string; error?: { error?: { message?: string } } };
      throw new UserError(`Erro da IA (${err.status ?? '?'}): ${err.error?.error?.message ?? err.message}`);
    }
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new UserError('A IA não respondeu essa mensagem.');
  const text = res.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!text) throw new UserError('A IA não respondeu. Tente de novo.');
  return text;
}

const ask = (p: AskParams) => (PROVIDER === 'claude' ? askClaude(p) : askGemini(p));

// ---------- requests from the app ----------

async function handle(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (body.kind === 'tip') {
    const english = str(body.english, 300);
    const heard = str(body.heard, 300);
    if (!english || !heard) throw new UserError('Pedido inválido.');
    const tip = await ask({ system: TIP_SYSTEM, turns: [{ role: 'user', content: `Correta: ${english}\nEntendido: ${heard}` }] });
    return { tip };
  }

  if (body.kind === 'words') {
    const english = str(body.english, 300);
    const portuguese = str(body.portuguese, 300);
    if (!english) throw new UserError('Pedido inválido.');
    const raw = await ask({ system: WORDS_SYSTEM, turns: [{ role: 'user', content: `${english}\n${portuguese}` }], json: 'words' });
    try {
      const out = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) as { words?: { w?: string; pt?: string }[] };
      const words = (out.words ?? [])
        .map((x) => ({ w: str(x.w, 40).toLowerCase(), pt: str(x.pt, 60) }))
        .filter((x, i, all) => x.w && x.pt && all.findIndex((y) => y.w === x.w) === i);
      if (!words.length) throw new Error('empty');
      return { words };
    } catch {
      throw new UserError('A IA não mandou as palavras. Tente de novo.');
    }
  }

  if (body.kind === 'teacher') {
    const where = str(body.where, 80) || 'curso';
    const learned = (Array.isArray(body.learned) ? body.learned : [])
      .map((p) => str(p, 200))
      .filter(Boolean)
      .slice(-MAX_VOCAB);
    let turns: Turn[] = (Array.isArray(body.history) ? body.history : [])
      .map((t) => {
        const o = (t ?? {}) as Record<string, unknown>;
        return { role: o.role === 'assistant' ? ('assistant' as const) : ('user' as const), content: str(o.text, 500) };
      })
      .filter((t) => t.content)
      .slice(-MAX_TURNS);
    // Both APIs want the conversation to start with the student.
    while (turns.length && turns[0].role !== 'user') turns = turns.slice(1);
    if (!turns.length) throw new UserError('Pedido inválido.');

    const raw = await ask({ system: teacherSystem(where, learned), turns, json: 'teacher' });
    try {
      const out = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) as { reply?: string; fix?: string };
      return { reply: (out.reply ?? '').trim(), fix: (out.fix ?? '').trim() };
    } catch {
      return { reply: raw, fix: '' };
    }
  }

  throw new UserError('Pedido inválido.');
}

// Always 200 with { error } for expected failures: the app shows the message as is.
Deno.serve(async (req) => {
  let out: Record<string, unknown>;
  try {
    out = await handle((await req.json()) as Record<string, unknown>);
  } catch (e) {
    console.error(e);
    out = { error: e instanceof UserError ? e.message : 'Erro da IA. Tente de novo.' };
  }
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
});
