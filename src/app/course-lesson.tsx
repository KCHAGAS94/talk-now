import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState } from '@/components/ui';
import { findCourseLesson } from '@/lib/courseLessons';
import { getNativeSpeed } from '@/lib/nativeSpeed';
import { speak, stopAll } from '@/lib/audio';
import { colors, radius, spacing } from '@/lib/theme';

/** A lesson of the "Curso" tab. Aula 1: the alphabet, each letter with its phonetic; tap to hear. */
export default function CourseLessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = findCourseLesson(id);
  // Letter being spoken (highlighted), and whether "Ouvir todas" is running.
  const [current, setCurrent] = useState<string | null>(null);
  const [playingAll, setPlayingAll] = useState(false);
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current++;
    setPlayingAll(false);
    setCurrent(null);
    void stopAll();
  }, []);

  // Leaving the screen stops the audio.
  useFocusEffect(useCallback(() => stop, [stop]));

  if (!lesson) return <EmptyState icon="school" title="Aula não encontrada" text="Volte e escolha uma aula do curso." />;

  const sayLetter = async (letter: string) => {
    run.current++;
    setPlayingAll(false);
    setCurrent(letter);
    await speak(letter, getNativeSpeed(), 'en');
    setCurrent((c) => (c === letter ? null : c));
  };

  const playAll = async () => {
    if (playingAll) return stop();
    const me = ++run.current;
    setPlayingAll(true);
    for (const l of lesson.letters) {
      if (run.current !== me) return;
      setCurrent(l.letter);
      await speak(l.letter, getNativeSpeed(), 'en');
      await new Promise((r) => setTimeout(r, 350));
    }
    if (run.current === me) {
      setPlayingAll(false);
      setCurrent(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: `Aula ${lesson.number} · ${lesson.title}` }} />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.intro}>
          Toque numa letra para ouvir. Embaixo de cada uma está como se fala o nome dela em inglês, escrito do jeito brasileiro.
        </Text>
        <View style={styles.grid}>
          {lesson.letters.map((l) => {
            const active = current === l.letter;
            return (
              <Pressable
                key={l.letter}
                onPress={() => sayLetter(l.letter)}
                style={({ pressed }) => [styles.cell, active && styles.cellActive, pressed && { opacity: 0.7 }]}
                accessibilityLabel={`Letra ${l.letter}, fala-se ${l.phonetic}`}
              >
                <Text style={[styles.letter, active && { color: colors.primary }]}>
                  {l.letter}
                  <Text style={styles.lower}>{l.letter.toLowerCase()}</Text>
                </Text>
                <Text style={styles.phonetic}>({l.phonetic})</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label={playingAll ? 'Parar' : 'Ouvir o alfabeto inteiro'}
          icon={playingAll ? 'stop' : 'play'}
          variant={playingAll ? 'danger' : 'primary'}
          onPress={playAll}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  intro: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: {
    width: '31.5%',
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cellActive: { borderColor: colors.primary, backgroundColor: colors.primaryDim },
  letter: { color: colors.text, fontSize: 34, fontWeight: '900' },
  lower: { color: colors.textMuted, fontSize: 24, fontWeight: '700' },
  phonetic: { color: colors.accent, fontSize: 16, fontStyle: 'italic' },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
});
