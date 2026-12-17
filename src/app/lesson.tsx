import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BlankTypeExercise,
  DictationExercise,
  MeaningExercise,
  PresentStep,
  SpeakExercise,
  type ExerciseProps,
} from '@/components/exercises';
import { Button, EmptyState, levelColor } from '@/components/ui';
import { stopAll } from '@/lib/audio';
import { lessonXp, stageKey } from '@/lib/course';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import { LEVELS, type Phrase } from '@/lib/types';

type Step = { key: string; kind: 'present' | 'exercise'; phrase: Phrase };

const EXERCISE: Record<number, (p: ExerciseProps) => ReactNode> = {
  1: BlankTypeExercise,
  2: MeaningExercise,
  3: SpeakExercise,
  4: DictationExercise,
};

type Result = { xp: number; mistakes: number; message: string };

export default function LessonScreen() {
  const params = useLocalSearchParams<{ level: string; day: string }>();
  const level = Number(params.level);
  const day = Number(params.day);
  const stage = { level, day };
  const { progress, phrases: all, attachRecording, completeLessons, markPracticed, changeMastery } = usePhrases();

  const dayPhrases = progress.phrasesByDay.get(day) ?? [];
  // Present each phrase, then its exercise. Frozen at start: wrong answers are appended later.
  const [steps, setSteps] = useState<Step[]>(() =>
    dayPhrases.flatMap((p) => [
      { key: `present-${p.id}`, kind: 'present' as const, phrase: p },
      { key: `ex-${p.id}-0`, kind: 'exercise' as const, phrase: p },
    ]),
  );
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [answer, setAnswer] = useState<boolean | null>(null);
  // First result of each step already passed (present = true). Going back to a step doesn't count it twice.
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [mistakes, setMistakes] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [saving, setSaving] = useState(false);

  const totalUnits = dayPhrases.length * 2;
  // Progress bar: each phrase counts once for its presentation and once when its exercise is right.
  const doneUnits = new Set(
    steps.filter((s) => results[s.key] === true).map((s) => `${s.kind}-${s.phrase.id}`),
  ).size;
  const color = levelColor(level);
  const Exercise = EXERCISE[level];

  const quit = () => {
    if (result) {
      router.back();
      return;
    }
    Alert.alert('Sair da lição?', 'O progresso desta lição será perdido.', [
      { text: 'Continuar lição', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: () => {
          stopAll();
          router.back();
        },
      },
    ]);
  };

  if (!Exercise || dayPhrases.length === 0 || (!progress.isUnlocked(stage) && !result)) {
    return (
      <SafeAreaView style={styles.safe}>
        <EmptyState icon="lock-closed" title="Lição indisponível" text="Conclua as lições anteriores da trilha.">
          <Button label="Voltar" variant="secondary" onPress={() => router.back()} />
        </EmptyState>
      </SafeAreaView>
    );
  }

  const finish = async (finalMistakes: number) => {
    setSaving(true);
    stopAll();
    const firstTime = !progress.isDone(stage);
    const xp = lessonXp(firstTime, finalMistakes);
    let message = 'Lição revisada. Mandou bem! (XP só na primeira vez que conclui o dia.)';
    if (firstTime) {
      const i = progress.stages.findIndex((s) => stageKey(s) === stageKey(stage));
      const next = progress.stages[i + 1];
      message = !next
        ? '🏆 Você concluiu o curso inteiro!'
        : next.level !== level
          ? `🎉 Nível ${next.level} liberado: ${LEVELS[next.level].name}!`
          : `🔓 Dia ${next.day} liberado!`;
    }
    await completeLessons([stage], xp);
    await markPracticed();
    setResult({ xp, mistakes: finalMistakes, message });
    setSaving(false);
  };

  const step = steps[index];
  // Use the live phrase so a recording made during the lesson is playable right away.
  const live = step ? (all.find((p) => p.id === step.phrase.id) ?? step.phrase) : null;

  // A step seen before (the user came back to it): Continue just moves on, nothing is counted again.
  const revisit = step ? results[step.key] !== undefined : false;

  const advance = () => {
    stopAll();
    let nextSteps = steps;
    let nextMistakes = mistakes;
    if (!revisit) {
      const ok = step.kind === 'present' || answer === true;
      setResults((r) => ({ ...r, [step.key]: ok }));
      if (!ok) {
        // Duolingo-style: a missed item comes back at the end until it is right.
        nextMistakes = mistakes + 1;
        nextSteps = [...steps, { ...step, key: `ex-${step.phrase.id}-${steps.length}` }];
        setSteps(nextSteps);
        setMistakes(nextMistakes);
      }
    }
    setAnswer(null);
    setReady(false);
    if (index + 1 >= nextSteps.length) finish(nextMistakes);
    else setIndex(index + 1);
  };

  /** Back to the previous question (or phrase), to see or redo it. */
  const goBack = () => {
    if (index === 0) return;
    stopAll();
    setAnswer(null);
    setReady(false);
    setIndex(index - 1);
  };

  const onAnswered = (correct: boolean) => {
    setAnswer(correct);
    // Redoing a question after going back doesn't change the phrase's mastery again.
    if (!revisit) changeMastery(step.phrase.id, correct ? 1 : -1);
  };

  // ---------- finished ----------
  if (result) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.done}>
          <Text style={styles.doneEmoji}>{result.mistakes === 0 ? '🌟' : '✅'}</Text>
          <Text style={styles.doneTitle}>Lição concluída!</Text>
          <Text style={styles.doneSub}>
            Nível {level} · Dia {day}
          </Text>
          <View style={styles.doneStats}>
            <View style={[styles.doneStat, { borderColor: colors.accent }]}>
              <Text style={[styles.doneStatValue, { color: colors.accent }]}>+{result.xp}</Text>
              <Text style={styles.doneStatLabel}>XP</Text>
            </View>
            <View style={[styles.doneStat, { borderColor: colors.success }]}>
              <Text style={[styles.doneStatValue, { color: colors.success }]}>
                {Math.round((dayPhrases.length / (dayPhrases.length + result.mistakes)) * 100)}%
              </Text>
              <Text style={styles.doneStatLabel}>precisão</Text>
            </View>
          </View>
          <Text style={styles.doneMessage}>{result.message}</Text>
        </View>
        <View style={styles.footer}>
          <Button label="Continuar" onPress={() => router.dismissTo('/')} />
        </View>
      </SafeAreaView>
    );
  }

  // ---------- in progress ----------
  const canContinue = revisit || (step.kind === 'present' ? ready : answer !== null);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable onPress={quit} hitSlop={12} accessibilityLabel="Sair da lição">
          <Ionicons name="close" size={28} color={colors.textMuted} />
        </Pressable>
        <Pressable
          onPress={goBack}
          disabled={index === 0}
          hitSlop={12}
          accessibilityLabel="Voltar para a pergunta anterior"
          style={{ opacity: index === 0 ? 0.25 : 1 }}
        >
          <Ionicons name="arrow-back" size={26} color={colors.textMuted} />
        </Pressable>
        <View style={styles.track}>
          <View style={[styles.fill, { backgroundColor: color, width: `${(doneUnits / totalUnits) * 100}%` }]} />
        </View>
        <Text style={[styles.levelTag, { color }]}>{LEVELS[level].short}</Text>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step.kind === 'present' ? (
            <PresentStep
              key={step.key}
              phrase={live!}
              level={level}
              onReady={() => setReady(true)}
              onRecorded={(uri, heard) => attachRecording(step.phrase.id, uri, heard)}
            />
          ) : (
            <Exercise key={step.key} phrase={live!} all={all} onAnswered={onAnswered} />
          )}
        </ScrollView>

        <View
          style={[
            styles.footer,
            answer === true && { backgroundColor: colors.successDim },
            answer === false && { backgroundColor: colors.dangerDim },
          ]}
        >
          {answer === false && !revisit && <Text style={styles.retryNote}>Essa frase volta no fim da lição.</Text>}
          {revisit && answer === null && <Text style={styles.reviewNote}>Revendo: refaça se quiser ou toque em Continuar.</Text>}
          <Button label={saving ? 'Salvando…' : 'Continuar'} onPress={advance} disabled={!canContinue || saving} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  track: { flex: 1, height: 14, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: 14, borderRadius: radius.pill },
  levelTag: { fontWeight: '900', fontSize: 14 },
  content: { padding: spacing.lg, paddingBottom: 32 },
  footer: { padding: spacing.lg, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  retryNote: { color: colors.danger, fontWeight: '700', textAlign: 'center' },
  reviewNote: { color: colors.textMuted, fontWeight: '600', textAlign: 'center' },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  doneEmoji: { fontSize: 72 },
  doneTitle: { color: colors.text, fontSize: 30, fontWeight: '900' },
  doneSub: { color: colors.textMuted, fontSize: 15 },
  doneStats: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  doneStat: { borderWidth: 2, borderRadius: radius.lg, paddingVertical: spacing.md, paddingHorizontal: spacing.xl, alignItems: 'center' },
  doneStatValue: { fontSize: 26, fontWeight: '900' },
  doneStatLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  doneMessage: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center', marginTop: spacing.lg },
});
