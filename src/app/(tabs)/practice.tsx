import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BlankExercise, ShadowExercise, WriteExercise } from '@/components/exercises';
import { Button, Card, Chip, EmptyState, SectionLabel, Segmented } from '@/components/ui';
import { stopAll } from '@/lib/audio';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import type { Phrase } from '@/lib/types';

type QType = 'write' | 'blank' | 'shadow';
type Question = { key: string; type: QType; phrase: Phrase };

const TYPE_LABEL: Record<QType, string> = {
  write: 'Escrita exata',
  blank: 'Completar a lacuna',
  shadow: 'Treino de fala',
};

function buildSession(phrases: Phrase[], count: number, types: QType[]): Question[] {
  // Weaker phrases are more likely to be picked.
  const weighted = phrases
    .map((p) => ({ p, r: Math.random() * (6 - p.masteryLevel) }))
    .sort((a, b) => b.r - a.r)
    .map((x) => x.p);
  // With fewer phrases than questions, phrases are reused (cycling, so never twice in a row).
  return Array.from({ length: count }, (_, i) => {
    const phrase = weighted[i % weighted.length];
    return { key: `${i}-${phrase.id}`, phrase, type: types[Math.floor(Math.random() * types.length)] };
  });
}

export default function PracticeScreen() {
  const { phrases, changeMastery, markPracticed } = usePhrases();
  const [count, setCount] = useState(5);
  const [types, setTypes] = useState<QType[]>(['write', 'blank', 'shadow']);
  const [session, setSession] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(boolean | null)[]>([]);

  useFocusEffect(useCallback(() => () => void stopAll(), []));

  const start = () => {
    const qs = buildSession(phrases, count, types);
    setSession(qs);
    setAnswers(qs.map(() => null));
    setIndex(0);
  };

  const toggleType = (t: QType) =>
    setTypes((cur) => (cur.includes(t) ? (cur.length > 1 ? cur.filter((x) => x !== t) : cur) : [...cur, t]));

  if (phrases.length === 0) {
    return <EmptyState icon="barbell-outline" title="Sem frases para praticar" text="Os exercícios usam só o vocabulário salvo no aparelho. Adicione frases primeiro." />;
  }

  // ---------- setup ----------
  if (!session) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.title}>Tempo Livre</Text>
          <Text style={styles.muted}>
            Uma sessão rápida com frases sorteadas do seu vocabulário ({phrases.length} salvas). As que você ainda domina menos
            aparecem com mais frequência.
          </Text>
        </Card>

        <View style={{ gap: spacing.xs }}>
          <SectionLabel>Número de questões</SectionLabel>
          <Segmented value={count} onChange={setCount} options={[5, 7, 10].map((v) => ({ value: v, label: `${v}` }))} />
        </View>

        <View style={{ gap: spacing.xs }}>
          <SectionLabel>Tipos de exercício</SectionLabel>
          <View style={styles.chips}>
            {(Object.keys(TYPE_LABEL) as QType[]).map((t) => (
              <Chip key={t} label={TYPE_LABEL[t]} selected={types.includes(t)} onPress={() => toggleType(t)} />
            ))}
          </View>
        </View>

        <Button label="Começar" icon="play" onPress={start} />
      </ScrollView>
    );
  }

  // ---------- results ----------
  if (index >= session.length) {
    const right = answers.filter((a) => a === true).length;
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }}>
          <Text style={styles.score}>
            {right}/{session.length}
          </Text>
          <Text style={styles.muted}>{right === session.length ? 'Sessão perfeita! 🎉' : 'Sessão concluída. Bora de novo?'}</Text>
        </Card>
        <View style={{ gap: spacing.sm }}>
          {session.map((q, i) => (
            <View key={q.key} style={styles.resultRow}>
              <Text style={{ color: answers[i] ? colors.success : colors.danger, fontWeight: '800' }}>{answers[i] ? '✓' : '✗'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{q.phrase.english}</Text>
                <Text style={{ color: colors.textFaint, fontSize: 12 }}>{TYPE_LABEL[q.type]}</Text>
              </View>
            </View>
          ))}
        </View>
        <Button label="Nova sessão" icon="refresh" onPress={start} />
        <Button label="Voltar" variant="secondary" onPress={() => setSession(null)} />
      </ScrollView>
    );
  }

  // ---------- question ----------
  const q = session[index];
  const answered = answers[index] !== null;

  const onAnswered = (correct: boolean) => {
    setAnswers((a) => a.map((v, i) => (i === index ? correct : v)));
    changeMastery(q.phrase.id, correct ? 1 : -1);
    markPracticed();
  };

  const next = () => {
    stopAll();
    setIndex((i) => i + 1);
  };

  const Exercise = q.type === 'write' ? WriteExercise : q.type === 'blank' ? BlankExercise : ShadowExercise;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <Text style={styles.muted}>
            {index + 1} de {session.length} · {TYPE_LABEL[q.type]}
          </Text>
          <Text style={styles.quit} onPress={() => setSession(null)}>
            Sair
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${((index + (answered ? 1 : 0)) / session.length) * 100}%` }]} />
        </View>

        {/* The phrase object is frozen at session start so mastery updates don't remount the exercise. */}
        <Exercise key={q.key} phrase={q.phrase} all={phrases} onAnswered={onAnswered} />

        {answered && <Button label={index + 1 < session.length ? 'Próxima' : 'Ver resultado'} icon="arrow-forward" onPress={next} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  score: { color: colors.text, fontSize: 56, fontWeight: '900' },
  resultRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quit: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: colors.primary },
});
