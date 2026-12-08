import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhraseCard } from '@/components/PhraseCard';
import { Button, Card, EmptyState, levelColor } from '@/components/ui';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, spacing } from '@/lib/theme';
import { LEVELS } from '@/lib/types';
import { usePhraseCardAudio } from '@/lib/usePhraseCardAudio';

export default function DayScreen() {
  const params = useLocalSearchParams<{ level: string; day: string }>();
  const level = Number(params.level);
  const day = Number(params.day);
  const { progress } = usePhrases();
  const { cardProps } = usePhraseCardAudio();
  const insets = useSafeAreaInsets();

  const stage = { level, day };
  const phrases = progress.phrasesByDay.get(day) ?? [];
  const unlocked = progress.isUnlocked(stage);
  const done = progress.isDone(stage);
  const info = LEVELS[level];
  const c = levelColor(level);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: `Nível ${level} · Dia ${day}` }} />
      {!info || !unlocked ? (
        <EmptyState icon="lock-closed" title="Lição bloqueada" text="Conclua as lições anteriores da trilha para liberar esta." />
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.container}>
            <Card style={{ gap: spacing.xs, borderColor: c }}>
              <Text style={[styles.levelName, { color: c }]}>
                {info.short} · {info.name}
              </Text>
              <Text style={styles.goal}>{info.goal}</Text>
              <Text style={styles.goal}>
                Estude as {phrases.length} frases abaixo: ouça, grave sua voz e depois faça a lição ({info.exercise}).
              </Text>
            </Card>

            {phrases.map((p) => (
              <PhraseCard key={p.id} {...cardProps(p)} displayLevel={level} showCategory={false} />
            ))}
          </ScrollView>

          {/* Bottom inset keeps the button above Android's navigation bar (edge-to-edge). */}
          <View style={[styles.footer, { paddingBottom: spacing.lg + insets.bottom }]}>
            <Button
              label={done ? 'Refazer lição' : 'Começar lição'}
              icon={done ? 'refresh' : 'play'}
              disabled={phrases.length === 0}
              onPress={() => router.push({ pathname: '/lesson', params: { level: String(level), day: String(day) } })}
            />
            {done && <Text style={styles.doneNote}>✓ Lição concluída. Refazer dá XP extra.</Text>}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 24 },
  levelName: { fontSize: 17, fontWeight: '900' },
  goal: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm, backgroundColor: colors.bg },
  doneNote: { color: colors.success, textAlign: 'center', fontSize: 13, fontWeight: '700' },
});
