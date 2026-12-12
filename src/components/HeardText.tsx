import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { pronunciationTip } from '@/lib/aiCoach';
import { checkSpeech } from '@/lib/speechMatch';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * What the phone understood in the user's recording. Green when it matches the
 * phrase (written differently is fine: "everyday" = "every day", "8:00" = "eight o'clock").
 * Otherwise only the words that differ are red, with a pronunciation tip when there is one,
 * and an AI correction on request (one call per phrase + recording, then cached).
 */
export function HeardText({ heard, english }: { heard: string; english: string }) {
  const check = checkSpeech(heard, english);
  const color = check.ok ? colors.success : colors.danger;
  const [ai, setAi] = useState<{ for: string; text?: string; error?: string; loading?: boolean } | null>(null);
  // A new recording hides the previous AI answer.
  const aiNow = ai && ai.for === heard ? ai : null;

  async function askAi() {
    setAi({ for: heard, loading: true });
    try {
      setAi({ for: heard, text: await pronunciationTip(english, heard) });
    } catch (e) {
      setAi({ for: heard, error: (e as Error).message });
    }
  }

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

        {!check.ok &&
          (aiNow?.text ? (
            <Text style={styles.aiText}>🤖 {aiNow.text}</Text>
          ) : (
            <View style={{ gap: 4 }}>
              <Pressable
                onPress={askAi}
                disabled={aiNow?.loading}
                style={({ pressed }) => [styles.aiBtn, pressed && { opacity: 0.6 }]}
                accessibilityLabel="Corrigir pronúncia com IA"
              >
                {aiNow?.loading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Ionicons name="sparkles" size={14} color={colors.accent} />
                )}
                <Text style={styles.aiBtnText}>{aiNow?.loading ? 'Perguntando à IA…' : 'Corrigir com IA'}</Text>
              </Pressable>
              {!!aiNow?.error && <Text style={styles.aiError}>{aiNow.error}</Text>}
            </View>
          ))}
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
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  aiBtnText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  aiText: { color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 4 },
  aiError: { color: colors.danger, fontSize: 12 },
});
