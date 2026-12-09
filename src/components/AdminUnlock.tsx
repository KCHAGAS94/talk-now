import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';

import { Button } from './ui';

const ADMIN_PASSWORD = 'loop0145';
/** Secret knock: three quick taps, a pause, three taps, a pause, three taps. */
const PATTERN = [3, 3, 3];
const QUICK_MS = 450; // max gap between taps of the same group
const PAUSE_MS = 2500; // max pause between groups
const SETTLE_MS = 600; // wait after the last tap before checking

/** Header title that opens the admin unlock dialog on the secret tap pattern. */
export function AdminTitle({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const groups = useRef<number[]>([]);
  const lastTap = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onTap = () => {
    const now = Date.now();
    const gap = now - lastTap.current;
    lastTap.current = now;
    if (groups.current.length === 0 || gap > PAUSE_MS) groups.current = [1];
    else if (gap <= QUICK_MS) groups.current[groups.current.length - 1]++;
    else groups.current.push(1);

    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const g = groups.current;
      if (g.length === PATTERN.length && g.every((n, i) => n === PATTERN[i])) {
        groups.current = [];
        setOpen(true);
      } else if (g.length >= PATTERN.length) {
        groups.current = [];
      }
    }, SETTLE_MS);
  };

  return (
    <>
      <Pressable onPress={onTap} hitSlop={8}>
        <Text style={styles.title}>{title}</Text>
      </Pressable>
      {open && <AdminDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function AdminDialog({ onClose }: { onClose: () => void }) {
  const { adminUnlocked, setAdminUnlocked } = usePhrases();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);

  const unlock = async () => {
    if (password !== ADMIN_PASSWORD) {
      setError(true);
      return;
    }
    await setAdminUnlocked(true);
    onClose();
  };

  const lockAgain = async () => {
    await setAdminUnlocked(false);
    onClose();
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.dialogTitle}>Modo admin</Text>
          {adminUnlocked ? (
            <>
              <Text style={styles.text}>Todos os dias estão desbloqueados. Quer bloquear de novo e voltar à trilha normal?</Text>
              <Button label="Bloquear de novo" icon="lock-closed" variant="danger" onPress={lockAgain} />
            </>
          ) : (
            <>
              <Text style={styles.text}>Digite a senha para desbloquear todos os dias.</Text>
              <TextInput
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  setError(false);
                }}
                onSubmitEditing={unlock}
                placeholder="Senha"
                placeholderTextColor={colors.textFaint}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
                style={[inputStyle, error && { borderColor: colors.danger }]}
              />
              {error && <Text style={styles.error}>Senha incorreta.</Text>}
              <Button label="Desbloquear" icon="lock-open" onPress={unlock} disabled={!password} />
            </>
          )}
          <Button label="Cancelar" variant="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', fontSize: 20 },
  backdrop: { flex: 1, backgroundColor: '#000000AA', justifyContent: 'center', padding: spacing.xl },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  dialogTitle: { color: colors.text, fontSize: 18, fontWeight: '900' },
  text: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontWeight: '700' },
});
