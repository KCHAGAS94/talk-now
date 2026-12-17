import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotesPanel } from '@/components/DayNotes';
import { Button, EmptyState, SectionLabel, type IconName } from '@/components/ui';
import { speak, stopAll } from '@/lib/audio';
import { findCourseLesson, getCourseNote, saveCourseNote, type LessonItem } from '@/lib/courseLessons';
import { getNativeSpeed } from '@/lib/nativeSpeed';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * A lesson of the "Curso" tab: items with their phonetic, tap one to hear it.
 * Aula 1 (alphabet) shows big tiles; Aula 2 (numbers) shows rows "1 · One · (uân)".
 */
export default function CourseLessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = findCourseLesson(id);
  const insets = useSafeAreaInsets();
  // Item being spoken ("section-index", numbers repeat across sections), and whether "Ouvir todos" runs.
  const [current, setCurrent] = useState<string | null>(null);
  const [playingAll, setPlayingAll] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [panelHeight, setPanelHeight] = useState(0);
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

  const openPractice = (mode: 'practice' | 'challenge') => {
    stop();
    router.push({ pathname: '/course-practice', params: { id: lesson.id, mode } });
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
      <Stack.Screen
        options={{
          title: `Aula ${lesson.number} · ${lesson.title}`,
          // Same notes icon as the lesson days; this note belongs to the course lesson.
          headerRight: () => (
            <Pressable
              onPress={() => setNotesOpen((o) => !o)}
              hitSlop={12}
              accessibilityLabel={notesOpen ? 'Fechar anotações da aula' : 'Anotações da aula'}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name={notesOpen ? 'create' : 'create-outline'} size={24} color={notesOpen ? colors.accent : colors.text} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={[styles.container, notesOpen && panelHeight > 0 && { paddingTop: panelHeight + spacing.md * 2 }]}
      >
        <Text style={styles.intro}>{lesson.intro}</Text>
        <Button
          label={playingAll ? 'Parar' : lesson.playAllLabel}
          icon={playingAll ? 'stop' : 'play'}
          variant={playingAll ? 'danger' : 'secondary'}
          onPress={playAll}
        />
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
                    {item.swatch ? (
                      <View style={[styles.swatch, { backgroundColor: item.swatch }]} />
                    ) : !item.label ? (
                      <View style={styles.iconSlot}>
                        <Ionicons name={(item.icon ?? 'calendar-outline') as IconName} size={26} color={active ? colors.primary : colors.textMuted} />
                      </View>
                    ) : (
                      <Text style={[styles.number, active && { color: colors.primary }]}>{item.label}</Text>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.english}>{item.english}</Text>
                      <Text style={styles.phonetic}>({item.phonetic})</Text>
                      {!!item.pt && <Text style={styles.pt}>{item.pt}</Text>}
                    </View>
                    <Ionicons name="volume-high" size={18} color={active ? colors.primary : colors.textFaint} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      {/* Floating notes panel, like the lesson day; the page behind still scrolls. */}
      {notesOpen && (
        <>
          <View style={styles.backdrop} />
          <View style={styles.notesPanel} onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}>
            <NotesPanel
              storeKey={`course-${lesson.id}`}
              load={() => getCourseNote(lesson.id)}
              save={(t) => saveCourseNote(lesson.id, t)}
              title="Anotações da aula"
              placeholder="Anote o que aprendeu nesta aula: dicas de pronúncia, dúvidas…"
              onClose={() => setNotesOpen(false)}
              autoFocus
            />
          </View>
        </>
      )}

      {/* Above Android's navigation bar (edge-to-edge). */}
      <View style={[styles.footer, { paddingBottom: spacing.lg + insets.bottom }]}>
        <Text style={styles.footerHint}>Já ouviu? Agora pratique:</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label="Praticar" icon="barbell" style={{ flex: 1 }} onPress={() => openPractice('practice')} />
          <Button label="Desafio" icon="trophy" variant="secondary" style={{ flex: 1 }} onPress={() => openPractice('challenge')} />
        </View>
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
  pt: { color: colors.textMuted, fontSize: 14 },
  iconSlot: { minWidth: 64, alignItems: 'flex-end' },
  // Border keeps black and white visible on the dark background.
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: colors.border },
  phonetic: { color: colors.accent, fontSize: 16, fontStyle: 'italic' },
  footer: { padding: spacing.lg, paddingTop: spacing.md, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  footerHint: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  // Visual dim only: touches pass through, so the lesson behind still scrolls.
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    zIndex: 10,
    elevation: 10,
    pointerEvents: 'none',
  },
  notesPanel: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 11,
    elevation: 11,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
});
