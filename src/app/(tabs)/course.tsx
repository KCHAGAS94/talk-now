import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { COURSE_LESSONS } from '@/lib/courseLessons';
import { colors, radius, spacing } from '@/lib/theme';

/** "Curso" tab: the list of lessons (Aula 1, Aula 2…). */
export default function CourseScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      {COURSE_LESSONS.map((l) => (
        <Pressable
          key={l.id}
          onPress={() => router.push({ pathname: '/course-lesson', params: { id: l.id } })}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
          accessibilityLabel={`Aula ${l.number}: ${l.title}`}
        >
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{l.number}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.kicker}>Aula {l.number}</Text>
            <Text style={styles.title}>{l.title}</Text>
            <Text style={styles.subtitle}>{l.subtitle}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textFaint} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 48 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    padding: spacing.md,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 20, fontWeight: '900' },
  kicker: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
});
