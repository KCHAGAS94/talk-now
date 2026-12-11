import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { colors, radius } from '@/lib/theme';

/** Square button that opens the translator on top of the current screen; back returns here. */
export function TranslatorButton() {
  return (
    <Pressable
      onPress={() => router.push('/translate')}
      accessibilityRole="button"
      accessibilityLabel="Abrir tradutor"
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name="language" size={26} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
