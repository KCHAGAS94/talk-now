import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { isTranslatorAvailable, modelsReady, translate } from 'offline-translator';

import { SectionLabel } from '@/components/ui';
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

/** "have = ter" for each word of the English phrase. Tap a word to hear it. */
export function WordBreakdown({ english }: { english: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const words = splitWords(english);
    // Nothing to translate: the component renders nothing (see below).
    if (words.length === 0 || !isTranslatorAvailable) return;
    let alive = true;
    // Wait for the user to stop typing.
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        if (!(await modelsReady())) {
          if (alive) setProblem('Baixe o tradutor offline na aba Tradutor para ver as palavras.');
          return;
        }
        const isQuestion = english.trim().endsWith('?');
        const out: Row[] = [];
        for (let i = 0; i < words.length; i++) {
          out.push({ word: words[i], pt: await wordMeaning(words[i], i === 0, isQuestion) });
        }
        if (alive) {
          setRows(out);
          setProblem(null);
        }
      } catch {
        if (alive) setProblem('Não deu para traduzir as palavras agora.');
      } finally {
        if (alive) setLoading(false);
      }
    }, 500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [english]);

  if (!isTranslatorAvailable || splitWords(english).length === 0) return null;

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
      <Text style={styles.hint}>Tradução de cada palavra solta: o sentido pode mudar na frase. Toque para ouvir.</Text>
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
