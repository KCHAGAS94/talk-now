// Supabase Edge Function "ai-coach": the only place that talks to Claude.
// The Anthropic key is a Supabase secret (ANTHROPIC_API_KEY), so it never ships in the app.
// The prompts live here too: whoever calls this function only gets English-teacher answers.
import Anthropic from 'npm:@anthropic-ai/sdk@^1.20.0';

const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY'), maxRetries: 1 });

const TIP_SYSTEM =
  'Você é um professor de pronúncia de inglês para brasileiros. Recebe a frase correta e o que o reconhecedor de voz entendeu. ' +
  'Responda em português, no máximo 2 frases curtas: qual palavra/som saiu errado e como corrigir, com a pronúncia escrita do jeito brasileiro entre parênteses. ' +
  'Se a diferença for só de escrita (ex.: "8" e "eight"), diga que a pronúncia está certa. Sem saudação, sem markdown.';

function teacherSystem(where: string, learned: string[]): string {
  return (
    `Você é o professor de inglês de um aluno brasileiro iniciante (${where}). ` +
    'Converse em inglês simples: no máximo 2 frases curtas em "reply", sempre terminando com uma pergunta. ' +
    'Monte suas frases principalmente com as frases e palavras que o aluno já aprendeu (lista abaixo), recombinando-as em frases novas para ele praticar. ' +
    'A mensagem do aluno vem do reconhecimento de voz: ignore pontuação e maiúsculas. ' +
    'Se ela tiver erro de gramática, palavra errada ou soar pouco natural, escreva em "fix", em português e curto: a frase certa em inglês e o porquê. Se estiver certa, "fix" vazio. ' +
    'Se o aluno falar em português ou pedir ajuda, oriente em "fix" e continue a conversa em inglês em "reply".\n' +
    `Frases aprendidas:\n${learned.join('\n')}`
  );
}

const TEACHER_FORMAT: Anthropic.Beta.BetaJSONOutputFormat = {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: { fix: { type: 'string' }, reply: { type: 'string' } },
    required: ['fix', 'reply'],
    additionalProperties: false,
  },
};

// Limits on what the app may send: each request stays small and cheap.
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const MAX_TURNS = 10;
const MAX_VOCAB = 150;

/** One cheap call: low effort, short answers; a declined request is retried on a fallback model. */
async function ask(
  params: Pick<Anthropic.Beta.MessageCreateParamsNonStreaming, 'system' | 'messages' | 'cache_control'>,
  format?: Anthropic.Beta.BetaJSONOutputFormat,
): Promise<string> {
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 1024,
    output_config: { effort: 'low', ...(format ? { format } : {}) },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    ...params,
  });
  if (res.stop_reason === 'refusal') throw new UserError('A IA não respondeu essa mensagem.');
  const text = res.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!text) throw new UserError('A IA não respondeu. Tente de novo.');
  return text;
}

class UserError extends Error {}

async function handle(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (body.kind === 'tip') {
    const english = str(body.english, 300);
    const heard = str(body.heard, 300);
    if (!english || !heard) throw new UserError('Pedido inválido.');
    const tip = await ask({ system: TIP_SYSTEM, messages: [{ role: 'user', content: `Correta: ${english}\nEntendido: ${heard}` }] });
    return { tip };
  }

  if (body.kind === 'teacher') {
    const where = str(body.where, 80) || 'curso';
    const learned = (Array.isArray(body.learned) ? body.learned : [])
      .map((p) => str(p, 200))
      .filter(Boolean)
      .slice(-MAX_VOCAB);
    let turns = (Array.isArray(body.history) ? body.history : [])
      .map((t) => {
        const o = (t ?? {}) as Record<string, unknown>;
        return { role: o.role === 'assistant' ? ('assistant' as const) : ('user' as const), content: str(o.text, 500) };
      })
      .filter((t) => t.content)
      .slice(-MAX_TURNS);
    // The API needs the conversation to start with the student.
    while (turns.length && turns[0].role !== 'user') turns = turns.slice(1);
    if (!turns.length) throw new UserError('Pedido inválido.');

    const raw = await ask(
      // Same system prompt every turn: the prompt cache serves it (and earlier turns) for less.
      { system: teacherSystem(where, learned), cache_control: { type: 'ephemeral' }, messages: turns },
      TEACHER_FORMAT,
    );
    try {
      const out = JSON.parse(raw) as { reply: string; fix: string };
      return { reply: out.reply.trim(), fix: out.fix.trim() };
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
    let error = 'Erro da IA. Tente de novo.';
    if (e instanceof UserError) error = e.message;
    else if (e instanceof Anthropic.AuthenticationError) error = 'A chave da IA no servidor é inválida.';
    else if (e instanceof Anthropic.RateLimitError) error = 'Muitos pedidos agora. Tente de novo em instantes.';
    else if (e instanceof Anthropic.APIError) {
      // Anthropic's own reason (e.g. "Your credit balance is too low"), so the problem shows in the app.
      const err = e as { status?: number; message: string; error?: { error?: { message?: string } } };
      const detail = err.error?.error?.message ?? err.message;
      error = `Erro da IA (${err.status ?? '?'}): ${detail}`;
    }
    console.error(e);
    out = { error };
  }
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
});
