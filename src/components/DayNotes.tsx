import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getNote, saveNote } from '@/lib/db';
import { colors, inputStyle, spacing } from '@/lib/theme';

import { Card } from './ui';

const SAVE_DELAY_MS = 700;

type PanelProps = {
  /** Identifies what is being edited; a new key reloads the text. */
  storeKey: string;
  load: () => Promise<string>;
  save: (text: string) => Promise<void>;
  title?: string;
  placeholder?: string;
  onFocus?: () => void;
  /** Shows a close (✕) button in the header. */
  onClose?: () => void;
  autoFocus?: boolean;
};

/** Free-text notes panel, saved automatically while typing. Where they are stored is up to `load`/`save`. */
export function NotesPanel({
  storeKey,
  load,
  save,
  title = 'Minhas anotações',
  placeholder,
  onFocus,
  onClose,
  autoFocus,
}: PanelProps) {
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<'idle' | 'pending' | 'saved'>('idle');
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Latest functions without making the effects depend on them (callers pass inline lambdas).
  const io = useRef({ load, save });
  useEffect(() => {
    io.current = { load, save };
  }, [load, save]);

  useEffect(() => {
    let alive = true;
    io.current.load().then((t) => {
      if (!alive) return;
      setText(t);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [storeKey]);

  // Saves whatever is still waiting when the panel closes.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (pending.current !== null) void io.current.save(pending.current);
    },
    [storeKey],
  );

  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const value = pending.current;
    if (value === null) return;
    pending.current = null;
    await io.current.save(value);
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
        <Text style={styles.title}>{title}</Text>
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
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          style={[inputStyle, styles.input]}
          textAlignVertical="top"
        />
      )}
    </Card>
  );
}

/** Notes for one lesson day. */
export function DayNotes({
  level,
  day,
  ...rest
}: { level: number; day: number } & Pick<PanelProps, 'onFocus' | 'onClose' | 'autoFocus'>) {
  return (
    <NotesPanel
      storeKey={`day-${level}-${day}`}
      load={() => getNote(level, day)}
      save={(t) => saveNote(level, day, t)}
      placeholder="Anote o que aprendeu hoje: palavras novas, dúvidas, dicas de pronúncia…"
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  status: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
  input: { height: 150, lineHeight: 22 },
});
