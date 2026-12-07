import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { PhraseCard, type PlayingKind } from '@/components/PhraseCard';
import { Chip, ChipRow, EmptyState } from '@/components/ui';
import { playFile, resolveAudio, SLOW_RATE, speak, stopAll, NORMAL_RATE } from '@/lib/audio';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import type { Phrase } from '@/lib/types';
import { useVoiceRecorder } from '@/lib/useVoiceRecorder';

const ALL = '__all__';

export default function VocabularyScreen() {
  const { phrases, categories, attachRecording } = usePhrases();
  const [filter, setFilter] = useState<string>(ALL);
  const [playing, setPlaying] = useState<{ id: string; kind: PlayingKind } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const recorder = useVoiceRecorder();
  const recordingFor = useRef<string | null>(null);
  const holdMode = useRef(false);
  // A category disappears when its last phrase is deleted or renamed.
  const activeFilter = filter !== ALL && categories.includes(filter) ? filter : ALL;
  const visible = useMemo(
    () => (activeFilter === ALL ? phrases : phrases.filter((p) => p.category === activeFilter)),
    [phrases, activeFilter],
  );

  // Stop audio when leaving the tab.
  useFocusEffect(
    useCallback(
      () => () => {
        stopAll();
        setPlaying(null);
      },
      [],
    ),
  );

  const finishRecording = useCallback(async () => {
    const id = recordingFor.current;
    recordingFor.current = null;
    const uri = await recorder.stop();
    if (id && uri) await attachRecording(id, uri);
  }, [recorder, attachRecording]);

  const startRecording = useCallback(
    async (p: Phrase) => {
      setPlaying(null);
      recordingFor.current = p.id;
      const ok = await recorder.start(p.id);
      if (!ok) recordingFor.current = null;
    },
    [recorder],
  );

  const onRecordTap = useCallback(
    (p: Phrase) => {
      if (recorder.isRecording || recordingFor.current) finishRecording();
      else startRecording(p);
    },
    [recorder.isRecording, finishRecording, startRecording],
  );

  const onRecordHoldStart = useCallback(
    (p: Phrase) => {
      if (recorder.isRecording || recordingFor.current) return;
      holdMode.current = true;
      startRecording(p);
    },
    [recorder.isRecording, startRecording],
  );

  const onRecordHoldEnd = useCallback(() => {
    if (!holdMode.current) return;
    holdMode.current = false;
    finishRecording();
  }, [finishRecording]);

  const run = useCallback(
    async (p: Phrase, kind: PlayingKind, task: () => Promise<void>) => {
      if (playing?.id === p.id && playing.kind === kind) {
        await stopAll();
        setPlaying(null);
        return;
      }
      setPlaying({ id: p.id, kind });
      await task();
      setPlaying((cur) => (cur?.id === p.id && cur.kind === kind ? null : cur));
    },
    [playing],
  );

  const onPlayMine = useCallback(
    (p: Phrase) => {
      const uri = resolveAudio(p.audioUri);
      if (uri) run(p, 'mine', () => playFile(uri));
    },
    [run],
  );

  const onSpeak = useCallback(
    (p: Phrase, slow: boolean) => run(p, slow ? 'slow' : 'tts', () => speak(p.english, slow ? SLOW_RATE : NORMAL_RATE)),
    [run],
  );

  const onEdit = useCallback((p: Phrase) => router.push({ pathname: '/phrase-form', params: { id: p.id } }), []);

  return (
    <View style={{ flex: 1 }}>
      {categories.length > 0 && (
        <View>
          <ChipRow>
            <Chip label={`Todos (${phrases.length})`} selected={activeFilter === ALL} onPress={() => setFilter(ALL)} />
            {categories.map((c) => (
              <Chip key={c} label={c} selected={activeFilter === c} onPress={() => setFilter(c)} />
            ))}
          </ChipRow>
        </View>
      )}

      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }}
        renderItem={({ item }) => (
          <PhraseCard
            phrase={item}
            hasAudio={!!resolveAudio(item.audioUri)}
            recording={recorder.activeKey === item.id}
            playing={playing?.id === item.id ? playing.kind : null}
            onRecordTap={onRecordTap}
            onRecordHoldStart={onRecordHoldStart}
            onRecordHoldEnd={onRecordHoldEnd}
            onPlayMine={onPlayMine}
            onSpeak={onSpeak}
            onEdit={onEdit}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="chatbubbles-outline"
            title="Nenhuma frase ainda"
            text="Toque no + para adicionar uma frase ou importar uma lista em JSON."
          />
        }
        ListFooterComponent={
          visible.length > 0 ? (
            <Text style={styles.hint}>Dica: toque em Gravar para iniciar/parar, ou segure o botão para gravar enquanto pressiona.</Text>
          ) : undefined
        }
      />

      {menuOpen && <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />}

      <View style={styles.fabArea}>
        {menuOpen && (
          <View style={styles.menu}>
            <MenuItem
              icon="create-outline"
              label="Nova frase"
              onPress={() => {
                setMenuOpen(false);
                router.push('/phrase-form');
              }}
            />
            <MenuItem
              icon="code-download-outline"
              label="Importar JSON em lote"
              onPress={() => {
                setMenuOpen(false);
                router.push('/import');
              }}
            />
          </View>
        )}
        <Pressable
          style={({ pressed }) => [styles.fab, { opacity: pressed ? 0.8 : 1 }]}
          onPress={() => setMenuOpen((o) => !o)}
          accessibilityLabel="Adicionar"
        >
          <Ionicons name={menuOpen ? 'close' : 'add'} size={30} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

function MenuItem({ icon, label, onPress }: { icon: 'create-outline' | 'code-download-outline'; label: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={onPress}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={styles.menuLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.textFaint, fontSize: 12, textAlign: 'center', marginTop: spacing.sm, paddingHorizontal: spacing.lg },
  fabArea: { position: 'absolute', right: spacing.lg, bottom: spacing.lg, alignItems: 'flex-end', gap: spacing.md },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  menu: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xs,
    minWidth: 230,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg },
  menuLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
});
