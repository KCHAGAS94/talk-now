import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { isTranslatorAvailable, modelsReady, translate } from 'offline-translator';

import { SectionLabel } from '@/components/ui';
import { wordsInContext } from '@/lib/aiCoach';
import { friendsConfigured } from '@/lib/friends';
import { speak } from '@/lib/audio';
import { colors, radius, spacing } from '@/lib/theme';

// Words a word-by-word machine translation gets wrong or leaves meaningless.
const FIXED: Record<string, string> = {
  a: 'um / uma',
  an: 'um / uma',
  the: 'o / a / os / as',
  to: 'para / (verbo)',
  i: 'eu',
  you: 'você',
  it: 'isso / ele',
  is: 'é / está',
  are: 'são / estão / é',
  am: 'sou / estou',
  of: 'de',
  in: 'em / no / na',
  on: 'em / sobre',
  at: 'em / às',
  can: 'pode / consegue',
};

// "Do/Does/Did" opening a question only marks it as a question.
const AUX_QUESTION = new Set(['do', 'does', 'did']);

/** Module cache: the same word isn't translated twice while the app is open. */
const cache = new Map<string, string>();

function splitWords(english: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of english.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) ?? []) {
    const w = raw.toLowerCase();
    if (seen.has(w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out;
}

async function wordMeaning(word: string, isFirst: boolean, isQuestion: boolean): Promise<string> {
  if (isFirst && isQuestion && AUX_QUESTION.has(word)) return '(indica pergunta)';
  if (FIXED[word]) return FIXED[word];
  const hit = cache.get(word);
  if (hit !== undefined) return hit;
  const pt = (await translate(word, 'en', 'pt')).trim().toLowerCase();
  cache.set(word, pt);
  return pt;
}

type Row = { word: string; pt: string };

/** Offline fallback: each word translated on its own (may miss the sense of the sentence). */
async function offlineRows(english: string): Promise<Row[]> {
  if (!isTranslatorAvailable) throw new Error('Sem internet e sem tradutor offline para ver as palavras.');
  if (!(await modelsReady())) throw new Error('Sem internet: baixe o tradutor offline na aba Tradutor para ver as palavras.');
  const words = splitWords(english);
  const isQuestion = english.trim().endsWith('?');
  const out: Row[] = [];
  for (let i = 0; i < words.length; i++) out.push({ word: words[i], pt: await wordMeaning(words[i], i === 0, isQuestion) });
  return out;
}

/**
 * "table = mesa" for each word of the English phrase, with the meaning it has in this
 * sentence (AI, using the Portuguese translation; saved per phrase). Without internet,
 * the offline translator gives each word on its own. Tap a word to hear it.
 */
export function WordBreakdown({ english, portuguese }: { english: string; portuguese: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [inContext, setInContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    // Nothing to translate: the component renders nothing (see below).
    if (splitWords(english).length === 0) return;
    let alive = true;
    // Wait for the user to stop typing (each new phrase is one AI call).
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        let out: Row[];
        let ctx = false;
        try {
          if (!friendsConfigured || !portuguese.trim()) throw new Error('offline');
          out = (await wordsInContext(english, portuguese)).map((x) => ({ word: x.w, pt: x.pt }));
          ctx = true;
        } catch {
          out = await offlineRows(english);
        }
        if (alive) {
          setRows(out);
          setInContext(ctx);
          setProblem(null);
        }
      } catch (e) {
        if (alive) setProblem((e as Error).message || 'Não deu para traduzir as palavras agora.');
      } finally {
        if (alive) setLoading(false);
      }
    }, 900);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [english, portuguese]);

  if (splitWords(english).length === 0) return null;

  return (
    <View>
      <SectionLabel>Palavras</SectionLabel>
      <View style={styles.box}>
        {problem ? (
          <Text style={styles.problem}>{problem}</Text>
        ) : rows.length === 0 && loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          rows.map((r) => (
            <Pressable
              key={r.word}
              onPress={() => speak(r.word)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              accessibilityLabel={`Ouvir ${r.word}`}
            >
              <Text style={styles.word}>{r.word}</Text>
              <Text style={styles.eq}>=</Text>
              <Text style={styles.pt}>{r.pt}</Text>
            </Pressable>
          ))
        )}
      </View>
      <Text style={styles.hint}>
        {inContext
          ? 'Significado de cada palavra nesta frase. Toque para ouvir.'
          : 'Sem internet: tradução de cada palavra solta, o sentido pode mudar na frase. Toque para ouvir.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  row: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: 6, gap: spacing.sm },
  word: { color: colors.primary, fontSize: 16, fontWeight: '700', minWidth: 90 },
  eq: { color: colors.textFaint, fontSize: 16 },
  pt: { color: colors.text, fontSize: 16, flex: 1 },
  problem: { color: colors.textMuted, fontSize: 14, paddingVertical: 6 },
  hint: { color: colors.textFaint, fontSize: 12, marginTop: spacing.xs },
});
