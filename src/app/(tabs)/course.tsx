import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Stars } from '@/components/CourseExercises';
import { COURSE_LESSONS, getCourseStars } from '@/lib/courseLessons';
import { colors, radius, spacing } from '@/lib/theme';

/** "Curso" tab: the list of lessons (Aula 1, Aula 2…), with the best challenge stars of each. */
export default function CourseScreen() {
  const [stars, setStars] = useState<Record<string, number>>({});

  // Back from a challenge: show the new stars.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      Promise.all(COURSE_LESSONS.map(async (l) => [l.id, await getCourseStars(l.id)] as const)).then((pairs) => {
        if (alive) setStars(Object.fromEntries(pairs));
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {COURSE_LESSONS.map((l) => (
        <Pressable
          key={l.id}
          onPress={() => router.push({ pathname: '/course-lesson', params: { id: l.id } })}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
          accessibilityLabel={`Aula ${l.number}: ${l.title}, ${stars[l.id] ?? 0} de 3 estrelas`}
        >
          <View style={[styles.badge, (stars[l.id] ?? 0) === 3 && { backgroundColor: colors.success }]}>
            {(stars[l.id] ?? 0) === 3 ? (
              <Ionicons name="checkmark" size={26} color="#fff" />
            ) : (
              <Text style={styles.badgeText}>{l.number}</Text>
            )}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.kicker}>Aula {l.number}</Text>
            <Text style={styles.title}>{l.title}</Text>
            <Text style={styles.subtitle}>{l.subtitle}</Text>
            <View style={{ marginTop: 4 }}>
              <Stars count={stars[l.id] ?? 0} />
            </View>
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
