import { Ionicons } from '@expo/vector-icons';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { saidCorrectly } from '@/lib/speechMatch';
import { colors, radius, spacing } from '@/lib/theme';
import { visibleParts, type Phrase } from '@/lib/types';

import { NativeButton } from './NativeButton';
import { PhraseText } from './PhraseText';
import { IconButton } from './ui';

export type PlayingKind = 'mine' | 'tts';

type Props = {
  phrase: Phrase;
  /** Course level the card is shown at: hides phonetic / translation / text accordingly. */
  displayLevel?: number;
  hasAudio: boolean;
  recording: boolean;
  playing: PlayingKind | null;
  onRecordTap: (p: Phrase) => void;
  onRecordHoldStart: (p: Phrase) => void;
  onRecordHoldEnd: () => void;
  onPlayMine: (p: Phrase) => void;
  onSpeak: (p: Phrase, rate: number) => void;
  onEdit?: (p: Phrase) => void;
  showCategory?: boolean;
};

function PhraseCardBase({
  phrase,
  displayLevel = 1,
  hasAudio,
  recording,
  playing,
  onRecordTap,
  onRecordHoldStart,
  onRecordHoldEnd,
  onPlayMine,
  onSpeak,
  onEdit,
  showCategory = true,
}: Props) {
  const [revealed, setRevealed] = useState(false);
  const vis = visibleParts(displayLevel);
  const show = revealed ? { english: true, phonetic: true, portuguese: true } : vis;
  const hidesSomething = !vis.english || !vis.phonetic || !vis.portuguese;

  return (
    <View style={[styles.card, recording && { borderColor: colors.danger }]}>
      {(showCategory || onEdit) && (
        <View style={styles.header}>
          <Text style={styles.category}>{showCategory ? phrase.category : ''}</Text>
          {onEdit && (
            <Pressable onPress={() => onEdit(phrase)} hitSlop={12} accessibilityLabel="Editar frase">
              <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
      )}

      <Pressable onLongPress={onEdit ? () => onEdit(phrase) : undefined}>
        {show.english ? (
          <PhraseText
            english={phrase.english}
            phonetic={show.phonetic ? phrase.phonetic : undefined}
            portuguese={show.portuguese ? phrase.portuguese : undefined}
          />
        ) : (
          <View style={styles.listenOnly}>
            <Ionicons name="headset" size={22} color={colors.danger} />
            <Text style={styles.listenOnlyText}>Só áudio: ouça a frase</Text>
          </View>
        )}
      </Pressable>

      {!!phrase.heard && !recording && <HeardText heard={phrase.heard} english={phrase.english} />}

      {!!phrase.note && (
        <View style={styles.note}>
          <Ionicons name="create-outline" size={16} color={colors.accent} style={{ marginTop: 2 }} />
          <Text style={styles.noteText}>{phrase.note}</Text>
        </View>
      )}

      {hidesSomething && (
        <Text style={styles.reveal} onPress={() => setRevealed((r) => !r)}>
          {revealed ? 'Ocultar' : 'Revelar'}
        </Text>
      )}

      <View style={styles.actions}>
        <IconButton
          icon={recording ? 'stop' : 'mic'}
          label={recording ? 'Parar' : hasAudio ? 'Regravar' : 'Gravar'}
          active={recording}
          activeColor={colors.danger}
          onPress={() => onRecordTap(phrase)}
          onLongPress={() => onRecordHoldStart(phrase)}
          onPressOut={onRecordHoldEnd}
        />
        <IconButton
          icon={playing === 'mine' ? 'stop' : 'person'}
          label="Minha voz"
          disabled={!hasAudio}
          active={playing === 'mine'}
          onPress={() => onPlayMine(phrase)}
        />
        <NativeButton active={playing === 'tts'} onPlay={(rate) => onSpeak(phrase, rate)} />
      </View>
    </View>
  );
}

export const PhraseCard = memo(PhraseCardBase);

/** What the phone understood in the user's recording: green when it matches the phrase, red otherwise. */
function HeardText({ heard, english }: { heard: string; english: string }) {
  const ok = saidCorrectly(heard, english);
  const color = ok ? colors.success : colors.danger;
  return (
    <View style={[styles.heard, { borderColor: color }]}>
      <Ionicons name={ok ? 'checkmark-circle' : 'close-circle'} size={18} color={color} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.heardLabel}>Você disse:</Text>
        <Text style={[styles.heardText, { color }]}>{heard}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  category: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  reveal: { color: colors.primary, fontWeight: '700', fontSize: 14, alignSelf: 'flex-start' },
  listenOnly: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  listenOnlyText: { color: colors.textMuted, fontSize: 16, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  note: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  noteText: { color: colors.textMuted, fontSize: 14, lineHeight: 20, flex: 1 },
  heard: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  heardLabel: { color: colors.textFaint, fontSize: 12, fontWeight: '700' },
  heardText: { fontSize: 17, fontWeight: '700', lineHeight: 23 },
});
