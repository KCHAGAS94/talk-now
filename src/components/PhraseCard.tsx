import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/lib/theme';
import type { Phrase } from '@/lib/types';

import { PhraseText } from './PhraseText';
import { IconButton, MasteryDots } from './ui';

export type PlayingKind = 'mine' | 'tts' | 'slow';

type Props = {
  phrase: Phrase;
  hasAudio: boolean;
  recording: boolean;
  playing: PlayingKind | null;
  onRecordTap: (p: Phrase) => void;
  onRecordHoldStart: (p: Phrase) => void;
  onRecordHoldEnd: () => void;
  onPlayMine: (p: Phrase) => void;
  onSpeak: (p: Phrase, slow: boolean) => void;
  onEdit: (p: Phrase) => void;
};

function PhraseCardBase({
  phrase,
  hasAudio,
  recording,
  playing,
  onRecordTap,
  onRecordHoldStart,
  onRecordHoldEnd,
  onPlayMine,
  onSpeak,
  onEdit,
}: Props) {
  return (
    <View style={[styles.card, recording && { borderColor: colors.danger }]}>
      <View style={styles.header}>
        <Text style={styles.category}>{phrase.category}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <MasteryDots level={phrase.masteryLevel} />
          <Pressable onPress={() => onEdit(phrase)} hitSlop={12} accessibilityLabel="Editar frase">
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>

      <Pressable onLongPress={() => onEdit(phrase)}>
        <PhraseText english={phrase.english} phonetic={phrase.phonetic} portuguese={phrase.portuguese} />
      </Pressable>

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
        <IconButton
          icon={playing === 'tts' ? 'stop' : 'volume-high'}
          label="Nativo"
          active={playing === 'tts'}
          onPress={() => onSpeak(phrase, false)}
        />
        <IconButton
          icon={playing === 'slow' ? 'stop' : 'volume-low'}
          label="Lento"
          badge="0.75"
          active={playing === 'slow'}
          onPress={() => onSpeak(phrase, true)}
        />
      </View>
    </View>
  );
}

export const PhraseCard = memo(PhraseCardBase);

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
  actions: { flexDirection: 'row', gap: spacing.sm },
});
