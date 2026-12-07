import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, SectionLabel, type IconName } from '@/components/ui';
import { resolveAudio } from '@/lib/audio';
import { exportBackup } from '@/lib/backup';
import { computeStreaks, localDay } from '@/lib/db';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import { LEARNED_THRESHOLD } from '@/lib/types';

export default function StatsScreen() {
  const { phrases, categories, practiceDays } = usePhrases();
  const [exporting, setExporting] = useState(false);

  const stats = useMemo(() => {
    const learned = phrases.filter((p) => p.masteryLevel >= LEARNED_THRESHOLD).length;
    const audios = phrases.filter((p) => resolveAudio(p.audioUri)).length;
    const { current, best } = computeStreaks(practiceDays);
    const byCategory = categories.map((c) => {
      const list = phrases.filter((p) => p.category === c);
      return { name: c, total: list.length, learned: list.filter((p) => p.masteryLevel >= LEARNED_THRESHOLD).length };
    });
    return { learned, audios, current, best, byCategory, practicedToday: practiceDays.includes(localDay()) };
  }, [phrases, categories, practiceDays]);

  const onExport = async () => {
    setExporting(true);
    try {
      await exportBackup(phrases, practiceDays);
    } catch (e) {
      Alert.alert('Não foi possível exportar', (e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.streak}>
        <Ionicons name="flame" size={40} color={stats.current > 0 ? colors.warning : colors.textFaint} />
        <View style={{ flex: 1 }}>
          <Text style={styles.streakNumber}>
            {stats.current} {stats.current === 1 ? 'dia' : 'dias'} seguidos
          </Text>
          <Text style={styles.muted}>
            {stats.practicedToday ? 'Você já praticou hoje. 💪' : 'Pratique hoje para manter a sequência.'} Recorde: {stats.best}
          </Text>
        </View>
      </Card>

      <View style={styles.grid}>
        <Stat icon="chatbubbles" label="Frases salvas" value={phrases.length} />
        <Stat icon="school" label="Aprendidas" value={stats.learned} color={colors.success} />
        <Stat icon="mic" label="Áudios gravados" value={stats.audios} color={colors.danger} />
        <Stat icon="calendar" label="Dias praticados" value={practiceDays.length} color={colors.accent} />
      </View>
      <Text style={styles.note}>
        Uma frase conta como aprendida a partir do nível {LEARNED_THRESHOLD} de 5 de domínio. Cada acerto nos exercícios sobe um nível
        e cada erro desce um.
      </Text>

      {stats.byCategory.length > 0 && (
        <View>
          <SectionLabel>Por bloco</SectionLabel>
          <Card style={{ gap: spacing.md }}>
            {stats.byCategory.map((c) => (
              <View key={c.name} style={{ gap: 6 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.catName}>{c.name}</Text>
                  <Text style={styles.muted}>
                    {c.learned}/{c.total}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${c.total ? (c.learned / c.total) * 100 : 0}%` }]} />
                </View>
              </View>
            ))}
          </Card>
        </View>
      )}

      <View style={{ gap: spacing.sm }}>
        <SectionLabel>Backup</SectionLabel>
        <Button label={exporting ? 'Exportando…' : 'Exportar backup (JSON)'} icon="share-outline" onPress={onExport} disabled={exporting || phrases.length === 0} />
        <Button label="Restaurar / importar JSON" icon="cloud-download-outline" variant="secondary" onPress={() => router.push('/import')} />
        <Text style={styles.note}>
          O backup contém os textos, categorias, níveis de domínio e dias praticados. As gravações de voz ficam apenas neste aparelho.
        </Text>
      </View>
    </ScrollView>
  );
}

function Stat({ icon, label, value, color = colors.primary }: { icon: IconName; label: string; value: number; color?: string }) {
  return (
    <Card style={styles.stat}>
      <Ionicons name={icon} size={22} color={color} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  streakNumber: { color: colors.text, fontSize: 22, fontWeight: '900' },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stat: { flexBasis: '47%', flexGrow: 1, gap: 4 },
  statValue: { color: colors.text, fontSize: 30, fontWeight: '900' },
  note: { color: colors.textFaint, fontSize: 12, lineHeight: 17 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  catName: { color: colors.text, fontWeight: '700' },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.success },
});
