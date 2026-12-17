import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState, SectionLabel } from '@/components/ui';
import { speak, stopAll } from '@/lib/audio';
import { findCourseLesson, type LessonItem } from '@/lib/courseLessons';
import { getNativeSpeed } from '@/lib/nativeSpeed';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * A lesson of the "Curso" tab: items with their phonetic, tap one to hear it.
 * Aula 1 (alphabet) shows big tiles; Aula 2 (numbers) shows rows "1 · One · (uân)".
 */
export default function CourseLessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = findCourseLesson(id);
  // Item being spoken ("section-index", numbers repeat across sections), and whether "Ouvir todos" runs.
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

  const sayOne = async (key: string, item: LessonItem) => {
    run.current++;
    setPlayingAll(false);
    setCurrent(key);
    await speak(item.say, getNativeSpeed(), 'en');
    setCurrent((c) => (c === key ? null : c));
  };

  const playAll = async () => {
    if (playingAll) return stop();
    const me = ++run.current;
    setPlayingAll(true);
    for (const [s, section] of lesson.sections.entries()) {
      for (const [i, item] of section.items.entries()) {
        if (run.current !== me) return;
        setCurrent(`${s}-${i}`);
        await speak(item.say, getNativeSpeed(), 'en');
        await new Promise((r) => setTimeout(r, 350));
      }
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
        <Text style={styles.intro}>{lesson.intro}</Text>
        {lesson.sections.map((section, s) => (
          <View key={s} style={{ gap: spacing.sm }}>
            {!!section.title && <SectionLabel>{section.title}</SectionLabel>}
            <View style={lesson.layout === 'grid' ? styles.grid : styles.list}>
              {section.items.map((item, i) => {
                const key = `${s}-${i}`;
                const active = current === key;
                return lesson.layout === 'grid' ? (
                  <Pressable
                    key={key}
                    onPress={() => sayOne(key, item)}
                    style={({ pressed }) => [styles.cell, active && styles.active, pressed && { opacity: 0.7 }]}
                    accessibilityLabel={`${item.label}, fala-se ${item.phonetic}`}
                  >
                    <Text style={[styles.letter, active && { color: colors.primary }]}>
                      {item.label}
                      <Text style={styles.lower}>{item.label.toLowerCase()}</Text>
                    </Text>
                    <Text style={styles.phonetic}>({item.phonetic})</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    key={key}
                    onPress={() => sayOne(key, item)}
                    style={({ pressed }) => [styles.row, active && styles.active, pressed && { opacity: 0.7 }]}
                    accessibilityLabel={`${item.label}, ${item.english}, fala-se ${item.phonetic}`}
                  >
                    <Text style={[styles.number, active && { color: colors.primary }]}>{item.label}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.english}>{item.english}</Text>
                      <Text style={styles.phonetic}>({item.phonetic})</Text>
                    </View>
                    <Ionicons name="volume-high" size={18} color={active ? colors.primary : colors.textFaint} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label={playingAll ? 'Parar' : lesson.playAllLabel}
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
  list: { gap: spacing.xs },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  active: { borderColor: colors.primary, backgroundColor: colors.primaryDim },
  letter: { color: colors.text, fontSize: 34, fontWeight: '900' },
  lower: { color: colors.textMuted, fontSize: 24, fontWeight: '700' },
  number: { color: colors.text, fontSize: 24, fontWeight: '900', minWidth: 64, textAlign: 'right' },
  english: { color: colors.text, fontSize: 18, fontWeight: '800' },
  phonetic: { color: colors.accent, fontSize: 16, fontStyle: 'italic' },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
});
