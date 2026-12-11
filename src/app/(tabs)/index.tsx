import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { levelColor } from '@/components/ui';
import { stageKey, type Stage } from '@/lib/course';
import { computeStreaks, localDay } from '@/lib/db';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import { LEVELS, MAX_LEVEL } from '@/lib/types';

// Horizontal offsets that make the path zigzag, Duolingo style.
const OFFSETS = [0, 48, 80, 48, 0, -48, -80, -48];
const NODE = 72;

export default function PathScreen() {
  const { progress, xp, practiceDays } = usePhrases();
  const { days, current, isDone, isUnlocked, doneCount, stages, ownPhrases } = progress;
  // The streak counts back from *today*: recompute when the date changes while the app stays open.
  const today = useToday();
  const streak = useMemo(() => computeStreaks(practiceDays, today).current, [practiceDays, today]);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrolledTo = useRef<string | null>(null);
  // Layout positions: level blocks relative to the list, the current node relative to its block.
  const levelY = useRef<Record<number, number>>({});
  const currentNodeY = useRef<number | null>(null);

  const open = (s: Stage) => {
    if (!isUnlocked(s)) {
      Alert.alert(
        'Lição bloqueada',
        current ? `Conclua primeiro o Nível ${current.level} · Dia ${current.day}.` : 'Esta lição ainda não está disponível.',
      );
      return;
    }
    router.push({ pathname: '/day', params: { level: String(s.level), day: String(s.day) } });
  };

  // Scroll the current lesson into view once it and its level block have been laid out.
  const tryScroll = () => {
    if (!current || currentNodeY.current === null) return;
    const blockY = levelY.current[current.level];
    const key = stageKey(current);
    if (blockY === undefined || scrolledTo.current === key) return;
    scrolledTo.current = key;
    scrollRef.current?.scrollTo({ y: Math.max(0, blockY + currentNodeY.current - 220), animated: false });
  };

  if (days.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Nenhum dia do curso encontrado.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.topBar}>
        <TopStat icon="flame" color={streak > 0 ? colors.warning : colors.textFaint} value={String(streak)} label={streak === 1 ? 'dia seguido' : 'dias seguidos'} />
        <TopStat icon="flash" color={colors.accent} value={String(xp)} label="XP" />
        <TopStat icon="trophy" color={colors.success} value={`${doneCount}/${stages.length}`} label="lições" />
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        {current === null && (
          <View style={[styles.section, { borderColor: colors.success, backgroundColor: colors.successDim }]}>
            <Text style={styles.sectionTitle}>🎉 Curso concluído!</Text>
            <Text style={styles.sectionSub}>Você completou os {MAX_LEVEL} níveis. Continue revisando no Tempo Livre e no Loop.</Text>
          </View>
        )}

        {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((level) => {
          const c = levelColor(level);
          const levelDone = days.filter((d) => isDone({ level, day: d })).length;
          const levelLocked = !days.some((d) => isUnlocked({ level, day: d }));
          return (
            <View
              key={level}
              style={{ width: '100%', alignItems: 'center' }}
              onLayout={(e) => {
                levelY.current[level] = e.nativeEvent.layout.y;
                tryScroll();
              }}
            >
              <View style={[styles.section, { borderColor: c, backgroundColor: c + (levelLocked ? '10' : '22') }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.sectionTitle, levelLocked && { color: colors.textMuted }]}>
                    {levelLocked ? '🔒 ' : ''}Nível {level} · {LEVELS[level].name}
                  </Text>
                  <Text style={[styles.sectionCount, { color: c }]}>
                    {levelDone}/{days.length}
                  </Text>
                </View>
                <Text style={styles.sectionSub}>{LEVELS[level].goal}</Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { backgroundColor: c, width: `${(levelDone / days.length) * 100}%` }]} />
                </View>
              </View>

              {days.map((day, i) => {
                const s = { level, day };
                const done = isDone(s);
                const isCurrent = current !== null && stageKey(current) === stageKey(s);
                const locked = !isUnlocked(s);
                // Opened only by the admin unlock: not done and not the next lesson.
                const adminOpen = !locked && !done && !isCurrent;
                return (
                  <View
                    key={day}
                    style={[styles.nodeWrap, { transform: [{ translateX: OFFSETS[i % OFFSETS.length] }] }]}
                    onLayout={
                      isCurrent
                        ? (e) => {
                            currentNodeY.current = e.nativeEvent.layout.y;
                            tryScroll();
                          }
                        : undefined
                    }
                  >
                    {isCurrent && (
                      <View style={[styles.startBubble, { borderColor: c }]}>
                        <Text style={[styles.startText, { color: c }]}>COMEÇAR</Text>
                      </View>
                    )}
                    <Pressable
                      onPress={() => open(s)}
                      accessibilityLabel={`Nível ${level}, Dia ${day}${done ? ', concluído' : locked ? ', bloqueado' : ''}`}
                      style={({ pressed }) => [
                        styles.node,
                        done && { backgroundColor: c },
                        isCurrent && { backgroundColor: c, borderWidth: 5, borderColor: c + '66', transform: [{ scale: 1.1 }] },
                        locked && { backgroundColor: colors.surfaceAlt },
                        adminOpen && { backgroundColor: colors.surfaceAlt, borderWidth: 3, borderColor: c },
                        { opacity: pressed ? 0.75 : 1 },
                      ]}
                    >
                      <Ionicons
                        name={done ? 'checkmark' : isCurrent ? 'star' : adminOpen ? 'lock-open' : 'lock-closed'}
                        size={done || isCurrent ? 32 : 24}
                        color={locked ? colors.textFaint : adminOpen ? c : '#fff'}
                      />
                    </Pressable>
                    <Text style={[styles.nodeLabel, locked && { color: colors.textFaint }]}>Dia {day}</Text>
                  </View>
                );
              })}
            </View>
          );
        })}

        <Pressable style={({ pressed }) => [styles.ownCard, pressed && { opacity: 0.8 }]} onPress={() => router.navigate('/my-phrases')}>
          <Ionicons name="create-outline" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.ownTitle}>Minhas frases ({ownPhrases.length})</Text>
            <Text style={styles.muted}>Suas frases fora da trilha. Adicione ou importe JSON.</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

/** Today's date (YYYY-MM-DD), refreshed when the app comes back and when this tab gets focus. */
function useToday(): string {
  const [today, setToday] = useState(localDay);
  useFocusEffect(useCallback(() => setToday(localDay()), []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setToday(localDay());
    });
    return () => sub.remove();
  }, []);
  return today;
}

function TopStat({ icon, color, value, label }: { icon: 'flame' | 'flash' | 'trophy'; color: string; value: string; label: string }) {
  return (
    <View style={styles.topStat}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={[styles.topValue, { color }]}>{value}</Text>
      <Text style={styles.topLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topStat: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  topValue: { fontSize: 17, fontWeight: '900' },
  topLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  content: { padding: spacing.lg, paddingBottom: 60, alignItems: 'center', gap: spacing.sm },
  section: {
    width: '100%',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.xs,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '900', flexShrink: 1 },
  sectionCount: { fontSize: 15, fontWeight: '900' },
  sectionSub: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden', marginTop: spacing.sm },
  fill: { height: 8 },
  nodeWrap: { alignItems: 'center', marginVertical: spacing.sm },
  node: {
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
  },
  nodeLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: 6 },
  startBubble: {
    borderWidth: 2,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 8,
    backgroundColor: colors.surface,
  },
  startText: { fontWeight: '900', fontSize: 13, letterSpacing: 1 },
  ownCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginTop: spacing.xl,
  },
  ownTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
});
