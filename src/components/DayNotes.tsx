import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getNote, saveNote } from '@/lib/db';
import { colors, inputStyle, spacing } from '@/lib/theme';

import { Card } from './ui';

const SAVE_DELAY_MS = 700;

/** Free-text notes for one lesson day, saved automatically while typing. */
export function DayNotes({
  level,
  day,
  onFocus,
  onClose,
  autoFocus,
}: {
  level: number;
  day: number;
  onFocus?: () => void;
  /** Shows a close (✕) button in the header. */
  onClose?: () => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<'idle' | 'pending' | 'saved'>('idle');
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    getNote(level, day).then((t) => {
      if (!alive) return;
      setText(t);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [level, day]);

  // Saves whatever is still waiting when the screen closes.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (pending.current !== null) saveNote(level, day, pending.current);
    },
    [level, day],
  );

  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const value = pending.current;
    if (value === null) return;
    pending.current = null;
    await saveNote(level, day, value);
    setStatus('saved');
  };

  const onChange = (value: string) => {
    setText(value);
    pending.current = value;
    setStatus('pending');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={styles.header}>
        <Ionicons name="create-outline" size={18} color={colors.accent} />
        <Text style={styles.title}>Minhas anotações</Text>
        <Text style={styles.status}>{status === 'pending' ? 'Salvando…' : status === 'saved' ? '✓ Salvo' : ''}</Text>
        {onClose && (
          <Pressable
            onPress={() => {
              flush();
              onClose();
            }}
            hitSlop={12}
            accessibilityLabel="Fechar anotações"
          >
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {loaded && (
        <TextInput
          value={text}
          onChangeText={onChange}
          onBlur={flush}
          onFocus={onFocus}
          autoFocus={autoFocus}
          multiline
          // Fixed height + internal scroll: the box never grows under the keyboard.
          scrollEnabled
          placeholder="Anote o que aprendeu hoje: palavras novas, dúvidas, dicas de pronúncia…"
          placeholderTextColor={colors.textFaint}
          style={[inputStyle, styles.input]}
          textAlignVertical="top"
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  status: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
  input: { height: 150, lineHeight: 22 },
});
