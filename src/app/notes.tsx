import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState, levelColor } from '@/components/ui';
import { getAllCourseNotes } from '@/lib/courseLessons';
import { getAllNotes, type NoteRecord } from '@/lib/db';
import { colors, radius, spacing } from '@/lib/theme';
import { LEVELS } from '@/lib/types';

/** Every lesson-day note, in course order (Nível 1 · Dia 1, Dia 2… then Nível 2…). Tap one to open its day. */
export default function NotesScreen() {
  const [notes, setNotes] = useState<NoteRecord[] | null>(null);
  const [courseNotes, setCourseNotes] = useState<Awaited<ReturnType<typeof getAllCourseNotes>>>([]);

  // Reload when coming back from a day or a lesson, where the note may have changed.
  useFocusEffect(
    useCallback(() => {
      getAllNotes().then(setNotes);
      getAllCourseNotes().then(setCourseNotes);
    }, []),
  );

  if (notes === null) return null;
  if (notes.length === 0 && courseNotes.length === 0) {
    return (
      <EmptyState
        icon="document-text-outline"
        title="Nenhuma anotação ainda"
        text="Abra um dia ou uma aula do curso e toque no ícone de anotação no topo para escrever."
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {courseNotes.length > 0 && (
        <Text style={[styles.levelTitle, { color: colors.primary }]}>Curso · Aulas</Text>
      )}
      {courseNotes.map(({ lesson, text }) => (
        <Pressable
          key={lesson.id}
          onPress={() => router.push({ pathname: '/course-lesson', params: { id: lesson.id } })}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
          accessibilityLabel={`Abrir Aula ${lesson.number}, ${lesson.title}`}
        >
          <View style={styles.cardHeader}>
            <Text style={styles.dayTitle}>
              Aula {lesson.number} · {lesson.title}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </View>
          <Text style={styles.text}>{text}</Text>
        </Pressable>
      ))}
      {notes.map((n, i) => {
        const newLevel = i === 0 || notes[i - 1].level !== n.level;
        return (
          <View key={`${n.level}-${n.day}`} style={{ gap: spacing.sm }}>
            {newLevel && (
              <Text style={[styles.levelTitle, { color: levelColor(n.level) }]}>
                Nível {n.level} · {LEVELS[n.level]?.name ?? ''}
              </Text>
            )}
            <Pressable
              onPress={() => router.push({ pathname: '/day', params: { level: String(n.level), day: String(n.day) } })}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
              accessibilityLabel={`Abrir Nível ${n.level}, Dia ${n.day}`}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.dayTitle}>
                  Nível {n.level} · Dia {n.day}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
              </View>
              <Text style={styles.text}>{n.text}</Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 48 },
  levelTitle: { fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  text: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
});
