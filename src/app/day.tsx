import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayNotes } from '@/components/DayNotes';
import { PhraseCard } from '@/components/PhraseCard';
import { TranslatorButton } from '@/components/TranslatorButton';
import { Button, Card, EmptyState, levelColor } from '@/components/ui';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, spacing } from '@/lib/theme';
import { LEVELS } from '@/lib/types';
import { usePhraseCardAudio } from '@/lib/usePhraseCardAudio';

export default function DayScreen() {
  const params = useLocalSearchParams<{ level: string; day: string }>();
  const level = Number(params.level);
  const day = Number(params.day);
  const { progress } = usePhrases();
  const { cardProps } = usePhraseCardAudio();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const [notesOpen, setNotesOpen] = useState(false);
  // Height of the floating notes panel: the list gets this much extra top space while
  // notes are open, so even the first phrase can be scrolled out from under the panel.
  const [panelHeight, setPanelHeight] = useState(0);

  const stage = { level, day };
  const phrases = progress.phrasesByDay.get(day) ?? [];
  const unlocked = progress.isUnlocked(stage);
  const done = progress.isDone(stage);
  const info = LEVELS[level];
  const c = levelColor(level);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: `Nível ${level} · Dia ${day}`,
          // Notes icon on the opposite side of the title.
          headerRight:
            info && unlocked
              ? () => (
                  <Pressable
                    onPress={() => setNotesOpen((o) => !o)}
                    hitSlop={12}
                    accessibilityLabel={notesOpen ? 'Fechar anotações' : 'Minhas anotações'}
                    style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                  >
                    <Ionicons name={notesOpen ? 'create' : 'create-outline'} size={24} color={notesOpen ? colors.accent : colors.text} />
                  </Pressable>
                )
              : undefined,
        }}
      />
      {!info || !unlocked ? (
        <EmptyState icon="lock-closed" title="Lição bloqueada" text="Conclua as lições anteriores da trilha para liberar esta." />
      ) : (
        // "padding" on Android too: with edge-to-edge the window no longer resizes for the keyboard.
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            contentContainerStyle={[styles.container, notesOpen && panelHeight > 0 && { paddingTop: panelHeight + spacing.md * 2 }]}
            keyboardShouldPersistTaps="handled"
          >
            <Card style={{ gap: spacing.xs, borderColor: c }}>
              <Text style={[styles.levelName, { color: c }]}>
                {info.short} · {info.name}
              </Text>
              <Text style={styles.goal}>{info.goal}</Text>
              <Text style={styles.goal}>
                Estude as {phrases.length} frases abaixo: ouça, grave sua voz e depois faça a lição ({info.exercise}).
              </Text>
            </Card>

            {phrases.map((p) => (
              <PhraseCard key={p.id} {...cardProps(p)} displayLevel={level} showCategory={false} />
            ))}
          </ScrollView>

          {/* Hidden while typing notes so the keyboard leaves room for the text.
              Bottom inset keeps the button above Android's navigation bar (edge-to-edge). */}
          {!keyboardOpen && (
            <View style={[styles.footer, { paddingBottom: spacing.lg + insets.bottom }]}>
              <View style={styles.footerRow}>
                <Button
                  label={done ? 'Refazer lição' : 'Começar lição'}
                  icon={done ? 'refresh' : 'play'}
                  disabled={phrases.length === 0}
                  onPress={() => router.push({ pathname: '/lesson', params: { level: String(level), day: String(day) } })}
                  style={{ flex: 1 }}
                />
                {/* Quick check in the translator; back returns to this day. */}
                <TranslatorButton />
              </View>
              {done && <Text style={styles.doneNote}>✓ Lição concluída. Refazer é só revisão (não dá XP).</Text>}
            </View>
          )}

          {/* Notes float above the phrases: backdrop + panel with a higher zIndex/elevation.
              Pinned to the top so the keyboard never covers it. */}
          {notesOpen && (
            <>
              {/* Visual dim only: touches pass through, so the phrases behind still scroll. */}
              <View style={styles.backdrop} />
              <View style={styles.notesPanel} onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}>
                <DayNotes level={level} day={day} onClose={() => setNotesOpen(false)} autoFocus />
              </View>
            </>
          )}
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 24 },
  levelName: { fontSize: 17, fontWeight: '900' },
  goal: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm, backgroundColor: colors.bg },
  footerRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'stretch' },
  doneNote: { color: colors.success, textAlign: 'center', fontSize: 13, fontWeight: '700' },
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
