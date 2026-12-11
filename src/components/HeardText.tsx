import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { saidCorrectly } from '@/lib/speechMatch';
import { colors, radius, spacing } from '@/lib/theme';

/** What the phone understood in the user's recording: green when it matches the phrase, red otherwise. */
export function HeardText({ heard, english }: { heard: string; english: string }) {
  const ok = saidCorrectly(heard, english);
  const color = ok ? colors.success : colors.danger;
  return (
    <View style={[styles.box, { borderColor: color }]}>
      <Ionicons name={ok ? 'checkmark-circle' : 'close-circle'} size={18} color={color} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>Você disse:</Text>
        <Text style={[styles.text, { color }]}>{heard}</Text>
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
});
