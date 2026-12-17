import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourseExercise, Stars } from '@/components/CourseExercises';
import { Button, EmptyState } from '@/components/ui';
import { stopAll } from '@/lib/audio';
import { findCourseLesson, saveCourseStars } from '@/lib/courseLessons';
import { buildRound, CHALLENGE_LIVES, isLetterLesson, retryOf, type PracticeMode, type RoundQuestion } from '@/lib/coursePractice';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';

const PRACTICE_XP = 10;
const XP_PER_STAR = 5;

type Finish = { correct: number; total: number; stars: number; xp: number; best: boolean; failed: boolean };

/**
 * "Praticar" (10 mixed exercises; wrong ones come back at the end) and "Desafio"
 * (10 questions, 3 lives, 1 to 3 stars) for a course lesson.
 */
export default function CoursePracticeScreen() {
  const { id, mode: modeParam } = useLocalSearchParams<{ id: string; mode: PracticeMode }>();
  const lesson = findCourseLesson(id);
  const mode: PracticeMode = modeParam === 'challenge' ? 'challenge' : 'practice';
  const challenge = mode === 'challenge';
  const insets = useSafeAreaInsets();
  const { addXp } = usePhrases();

  const [queue, setQueue] = useState<RoundQuestion[]>(() => (lesson ? buildRound(lesson, mode) : []));
  const [total, setTotal] = useState(queue.length);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [lives, setLives] = useState(CHALLENGE_LIVES);
  const [finish, setFinish] = useState<Finish | null>(null);
  // Right on the first try, out of the original questions (retries don't count).
  const firstTry = useRef({ correct: 0, wrong: 0 });
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(
    () => () => {
      void stopAll();
    },
    [],
  );

  if (!lesson) return <EmptyState icon="school" title="Aula não encontrada" text="Volte e escolha uma aula do curso." />;
  const q = queue[index];
  const isRetry = !!q?.retry;

  const onAnswered = (correct: boolean) => {
    if (answer !== null) return;
    setAnswer(correct);
    if (!isRetry) firstTry.current[correct ? 'correct' : 'wrong']++;
    if (challenge && !correct) setLives((l) => l - 1);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 150);
  };

  const end = async (failed: boolean) => {
    const { correct, wrong } = firstTry.current;
    let stars = 0;
    let xp = 0;
    let best = false;
    if (challenge) {
      stars = failed ? 0 : Math.max(0, 3 - wrong);
      xp = stars * XP_PER_STAR;
      best = stars > 0 && (await saveCourseStars(lesson.id, stars));
    } else xp = PRACTICE_XP;
    if (xp) await addXp(xp);
    setFinish({ correct, total, stars, xp, best, failed });
  };

  const next = () => {
    if (answer === null || !q) return;
    void stopAll();
    if (challenge && lives <= 0) return void end(true);
    let nextQueue = queue;
    // "Praticar": a wrong answer comes back once at the end of the round.
    if (!challenge && !answer && !isRetry) {
      const again = retryOf(q);
      nextQueue = [...queue, again];
      setQueue(nextQueue);
    }
    if (index + 1 >= nextQueue.length) return void end(false);
    setIndex(index + 1);
    setAnswer(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const restart = (m: PracticeMode) => {
    if (m !== mode) return router.replace({ pathname: '/course-practice', params: { id: lesson.id, mode: m } });
    const round = buildRound(lesson, m);
    firstTry.current = { correct: 0, wrong: 0 };
    setQueue(round);
    setTotal(round.length);
    setIndex(0);
    setAnswer(null);
    setLives(CHALLENGE_LIVES);
    setFinish(null);
  };

  const title = `${challenge ? 'Desafio' : 'Praticar'} · Aula ${lesson.number}`;

  if (finish) {
    return (
      <View style={{ flex: 1 }}>
        <Stack.Screen options={{ title }} />
        <ScrollView contentContainerStyle={styles.result}>
          {challenge ? (
            <>
              <Text style={styles.resultEmoji}>{finish.failed ? '💔' : '🏆'}</Text>
              <Text style={styles.resultTitle}>{finish.failed ? 'Acabaram as vidas' : 'Desafio concluído!'}</Text>
              <Stars count={finish.stars} size={44} />
              <Text style={styles.resultText}>
                {finish.failed
                  ? 'Pratique mais um pouco e tente de novo. Você consegue!'
                  : finish.stars === 3
                    ? 'Perfeito, sem nenhum erro!'
                    : `Você errou ${3 - finish.stars}. Faça de novo para ganhar 3 estrelas.`}
              </Text>
              {finish.best && <Text style={styles.best}>Novo recorde nesta aula!</Text>}
            </>
          ) : (
            <>
              <Text style={styles.resultEmoji}>🎉</Text>
              <Text style={styles.resultTitle}>Prática concluída!</Text>
              <Text style={styles.resultText}>
                Você acertou {finish.correct} de {finish.total} de primeira.
                {finish.correct < finish.total ? ' Os erros voltaram no fim para você fixar.' : ''}
              </Text>
            </>
          )}
          {finish.xp > 0 && <Text style={styles.xp}>+{finish.xp} XP</Text>}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: spacing.lg + insets.bottom, gap: spacing.sm }]}>
          {challenge ? (
            <>
              <Button label="Tentar o desafio de novo" icon="refresh" onPress={() => restart('challenge')} />
              <Button label="Praticar mais" icon="barbell" variant="secondary" onPress={() => restart('practice')} />
            </>
          ) : (
            <>
              <Button label="Fazer o desafio" icon="trophy" onPress={() => restart('challenge')} />
              <Button label="Praticar de novo" icon="refresh" variant="secondary" onPress={() => restart('practice')} />
            </>
          )}
          <Button label="Voltar para a aula" variant="ghost" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title,
          headerRight: challenge ? () => <Lives count={lives} /> : undefined,
        }}
      />
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(Math.min(index, queue.length) / queue.length) * 100}%` }]} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          {isRetry && <Text style={styles.retry}>🔁 Revisão: essa você errou antes</Text>}
          {q && (
            <CourseExercise key={q.id} q={q} letter={isLetterLesson(lesson)} allowSkip={!challenge} onAnswered={onAnswered} />
          )}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: spacing.lg + insets.bottom }]}>
          <Button
            label={challenge && answer === false && lives <= 0 ? 'Ver resultado' : 'Continuar'}
            icon="arrow-forward"
            disabled={answer === null}
            onPress={next}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function Lives({ count }: { count: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={`${count} vidas`}>
      {Array.from({ length: CHALLENGE_LIVES }, (_, i) => (
        <Ionicons key={i} name={i < count ? 'heart' : 'heart-outline'} size={22} color={colors.danger} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 32 },
  progressTrack: { height: 6, backgroundColor: colors.surfaceAlt },
  progressFill: { height: 6, backgroundColor: colors.success, borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm },
  retry: { color: colors.warning, fontWeight: '800', fontSize: 13, marginBottom: spacing.md },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  result: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  resultEmoji: { fontSize: 64 },
  resultTitle: { color: colors.text, fontSize: 26, fontWeight: '900', textAlign: 'center' },
  resultText: { color: colors.textMuted, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  best: { color: colors.warning, fontSize: 15, fontWeight: '800' },
  xp: { color: colors.success, fontSize: 22, fontWeight: '900' },
});
