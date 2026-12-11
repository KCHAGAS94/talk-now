import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { checkSpeech } from '@/lib/speechMatch';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * What the phone understood in the user's recording. Green when it matches the
 * phrase (written differently is fine: "everyday" = "every day", "8:00" = "eight o'clock").
 * Otherwise only the words that differ are red, with a pronunciation tip when there is one.
 */
export function HeardText({ heard, english }: { heard: string; english: string }) {
  const check = checkSpeech(heard, english);
  const color = check.ok ? colors.success : colors.danger;
  return (
    <View style={[styles.box, { borderColor: color }]}>
      <Ionicons name={check.ok ? 'checkmark-circle' : 'close-circle'} size={18} color={color} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.label}>Você disse:</Text>
        <Text style={styles.text}>
          {check.words.map((w, i) => (
            <Text key={i} style={{ color: w.ok ? colors.success : colors.danger, textDecorationLine: w.ok ? 'none' : 'underline' }}>
              {i > 0 ? ' ' : ''}
              {w.text}
            </Text>
          ))}
        </Text>
        {!!check.missing?.length && <Text style={styles.missing}>Faltou: {check.missing.join(', ')}</Text>}
        {!!check.tip && <Text style={styles.tip}>💡 {check.tip}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  label: { color: colors.textFaint, fontSize: 12, fontWeight: '700' },
  text: { fontSize: 17, fontWeight: '700', lineHeight: 23 },
  tip: { color: colors.accent, fontSize: 13, lineHeight: 18 },
  missing: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
});
