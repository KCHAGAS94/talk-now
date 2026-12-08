import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BlankExercise, DictationExercise, ShadowExercise, WriteExercise } from '@/components/exercises';
import { Button, Card, Chip, ChipRow, EmptyState, SectionLabel, Segmented } from '@/components/ui';
import { stopAll } from '@/lib/audio';
import { practicePhrases } from '@/lib/course';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import type { Phrase } from '@/lib/types';

type QType = 'write' | 'blank' | 'shadow' | 'dictation';
type Question = { key: string; type: QType; phrase: Phrase };

const TYPE_LABEL: Record<QType, string> = {
  write: 'Escrita exata',
  blank: 'Completar a lacuna',
  shadow: 'Treino de fala',
  dictation: 'Ditado',
};

const EXERCISE = { write: WriteExercise, blank: BlankExercise, shadow: ShadowExercise, dictation: DictationExercise };

/** XP for each correct answer in free practice. */
const XP_PER_CORRECT = 2;

function buildSession(pool: Phrase[], count: number, types: QType[]): Question[] {
  // Weaker phrases are more likely to be picked.
  const weighted = pool
    .map((p) => ({ p, r: Math.random() * (6 - p.masteryLevel) }))
    .sort((a, b) => b.r - a.r)
    .map((x) => x.p);
  // With fewer phrases than questions, phrases are reused (cycling, so never twice in a row).
  return Array.from({ length: count }, (_, i) => {
    const phrase = weighted[i % weighted.length];
    return { key: `${i}-${phrase.id}`, phrase, type: types[Math.floor(Math.random() * types.length)] };
  });
}

const ALL = '__all__';

export default function PracticeScreen() {
  const { phrases, progress, changeMastery, markPracticed, addXp } = usePhrases();
  const [count, setCount] = useState(5);
  const [types, setTypes] = useState<QType[]>(['write', 'blank', 'shadow', 'dictation']);
  const [group, setGroup] = useState(ALL);
  const [session, setSession] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(boolean | null)[]>([]);

  useFocusEffect(useCallback(() => () => void stopAll(), []));

  // Only what the learner has already studied: finished course days + their own phrases.
  const unlocked = useMemo(() => practicePhrases(progress), [progress]);
  const groups = useMemo(() => [...new Set(unlocked.map((p) => p.category))], [unlocked]);
  const activeGroup = group !== ALL && groups.includes(group) ? group : ALL;
  const pool = useMemo(() => unlocked.filter((p) => activeGroup === ALL || p.category === activeGroup), [unlocked, activeGroup]);

  const start = () => {
    if (!pool.length) return;
    const qs = buildSession(pool, count, types);
    setSession(qs);
    setAnswers(qs.map(() => null));
    setIndex(0);
  };

  const toggleType = (t: QType) =>
    setTypes((cur) => (cur.includes(t) ? (cur.length > 1 ? cur.filter((x) => x !== t) : cur) : [...cur, t]));

  if (unlocked.length === 0) {
    return (
      <EmptyState
        icon="lock-closed-outline"
        title="Tempo Livre bloqueado"
        text="O Tempo Livre usa as frases dos dias que você já concluiu na trilha. Conclua o Dia 1 para liberar."
      >
        <Button label="Ir para a trilha" icon="map" onPress={() => router.navigate('/')} />
      </EmptyState>
    );
  }

  // ---------- setup ----------
  if (!session) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.title}>Tempo Livre</Text>
          <Text style={styles.muted}>
            Revise as frases dos dias que você já concluiu ({progress.practicedDays.length}{' '}
            {progress.practicedDays.length === 1 ? 'dia' : 'dias'}, {unlocked.length} frases). As que você erra mais aparecem com
            mais frequência. Cada acerto vale {XP_PER_CORRECT} XP.
          </Text>
        </Card>

        {groups.length > 1 && (
          <View style={{ gap: spacing.xs, marginHorizontal: -spacing.lg }}>
            <View style={{ paddingHorizontal: spacing.lg }}>
              <SectionLabel>Dia</SectionLabel>
            </View>
            <ChipRow>
              <Chip label="Todos" selected={activeGroup === ALL} onPress={() => setGroup(ALL)} />
              {groups.map((g) => (
                <Chip key={g} label={g} selected={activeGroup === g} onPress={() => setGroup(g)} />
              ))}
            </ChipRow>
          </View>
        )}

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

        <Button label="Começar" icon="play" onPress={start} disabled={!pool.length} />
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
          <Text style={[styles.muted, { color: colors.accent, fontWeight: '800' }]}>+{right * XP_PER_CORRECT} XP</Text>
          <Text style={styles.muted}>{right === session.length ? 'Sessão perfeita! 🎉' : 'Sessão concluída. Bora de novo?'}</Text>
        </Card>
        <View style={{ gap: spacing.sm }}>
          {session.map((q, i) => (
            <View key={q.key} style={styles.resultRow}>
              <Text style={{ color: answers[i] ? colors.success : colors.danger, fontWeight: '800' }}>{answers[i] ? '✓' : '✗'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{q.phrase.english}</Text>
                <Text style={{ color: colors.textFaint, fontSize: 12 }}>
                  {q.phrase.category} · {TYPE_LABEL[q.type]}
                </Text>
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
  // Keep using the session's phrase object, but pick up a new recording if one was made.
  const live = phrases.find((p) => p.id === q.phrase.id) ?? q.phrase;

  const onAnswered = (correct: boolean) => {
    setAnswers((a) => a.map((v, i) => (i === index ? correct : v)));
    changeMastery(q.phrase.id, correct ? 1 : -1);
    if (correct) addXp(XP_PER_CORRECT);
    markPracticed();
  };

  const next = () => {
    stopAll();
    setIndex((i) => i + 1);
  };

  const Exercise = EXERCISE[q.type];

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

        <Exercise key={q.key} phrase={live} all={phrases} onAnswered={onAnswered} />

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
