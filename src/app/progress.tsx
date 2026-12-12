import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Card, levelColor, SectionLabel, type IconName } from '@/components/ui';
import { getAiKey, saveAiKey } from '@/lib/aiCoach';
import { resolveAudio } from '@/lib/audio';
import { exportBackup } from '@/lib/backup';
import { computeStreaks, localDay } from '@/lib/db';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';
import { LEVELS, MAX_LEVEL } from '@/lib/types';

export default function StatsScreen() {
  const { phrases, practiceDays, progress, lessons, xp } = usePhrases();
  const [exporting, setExporting] = useState(false);

  const stats = useMemo(() => {
    const audios = phrases.filter((p) => resolveAudio(p.audioUri)).length;
    const { current, best } = computeStreaks(practiceDays);
    const byLevel = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((level) => ({
      level,
      done: progress.days.filter((d) => progress.isDone({ level, day: d })).length,
    }));
    const studiedPhrases = progress.practicedDays.reduce((n, d) => n + (progress.phrasesByDay.get(d)?.length ?? 0), 0);
    return { audios, current, best, byLevel, studiedPhrases, practicedToday: practiceDays.includes(localDay()) };
  }, [phrases, practiceDays, progress]);

  const onExport = async () => {
    setExporting(true);
    try {
      await exportBackup(phrases, practiceDays, lessons, xp);
    } catch (e) {
      Alert.alert('Não foi possível exportar', (e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const totalDays = progress.days.length;
  const { current } = progress;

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

      <Card style={{ gap: spacing.sm }}>
        <SectionLabel>Onde você está</SectionLabel>
        <Text style={styles.where}>
          {current ? `Nível ${current.level} · Dia ${current.day}` : '🏆 Curso concluído'}
        </Text>
        {current && <Text style={styles.muted}>{LEVELS[current.level].name}</Text>}
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress.stages.length ? (progress.doneCount / progress.stages.length) * 100 : 0}%` }]} />
        </View>
        <Text style={styles.muted}>
          {progress.doneCount} de {progress.stages.length} lições concluídas
        </Text>
      </Card>

      <View style={styles.grid}>
        <Stat icon="flash" label="XP total" value={xp} color={colors.accent} />
        <Stat icon="chatbubbles" label="Frases estudadas" value={stats.studiedPhrases} color={colors.primary} />
        <Stat icon="mic" label="Áudios gravados" value={stats.audios} color={colors.danger} />
        <Stat icon="calendar" label="Dias praticados" value={practiceDays.length} color={colors.success} />
      </View>

      <View>
        <SectionLabel>Progresso por nível</SectionLabel>
        <Card style={{ gap: spacing.md }}>
          {stats.byLevel.map(({ level, done }) => (
            <View key={level} style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.catName}>
                  Nível {level} · {LEVELS[level].name}
                </Text>
                <Text style={styles.muted}>
                  {done}/{totalDays} dias
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { backgroundColor: levelColor(level), width: `${totalDays ? (done / totalDays) * 100 : 0}%` }]} />
              </View>
            </View>
          ))}
        </Card>
      </View>

      <View style={{ gap: spacing.sm }}>
        <SectionLabel>Backup</SectionLabel>
        <Button label={exporting ? 'Exportando…' : 'Exportar backup (JSON)'} icon="share-outline" onPress={onExport} disabled={exporting || phrases.length === 0} />
        <Button label="Restaurar / importar JSON" icon="cloud-download-outline" variant="secondary" onPress={() => router.push('/import')} />
        <Text style={styles.note}>
          O backup contém os textos, o progresso da trilha, o XP e os dias praticados. As gravações de voz ficam apenas neste aparelho.
        </Text>
      </View>

      <AiKeySection />
    </ScrollView>
  );
}

/** The Claude key stays only on this phone; it is not in the backup. */
function AiKeySection() {
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    getAiKey().then(setSaved);
  }, []);

  async function save(key: string) {
    await saveAiKey(key);
    setSaved(key.trim());
    setDraft('');
  }

  if (saved === null) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionLabel>IA (correção de pronúncia)</SectionLabel>
      {saved ? (
        <>
          <Text style={styles.muted}>Chave salva: …{saved.slice(-4)}</Text>
          <Button label="Remover chave" icon="trash-outline" variant="secondary" onPress={() => save('')} />
        </>
      ) : (
        <>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Cole aqui sua chave da Anthropic (sk-ant-…)"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            style={inputStyle}
          />
          <Button label="Salvar chave" icon="key-outline" onPress={() => save(draft)} disabled={!draft.trim()} />
        </>
      )}
      <Text style={styles.note}>
        Usada só quando você toca em &quot;Corrigir com IA&quot; numa frase que saiu errada. Cada dica fica guardada, então pedir de novo não gasta. A chave fica só neste aparelho (não vai no backup).
      </Text>
    </View>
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
  where: { color: colors.text, fontSize: 24, fontWeight: '900' },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stat: { flexBasis: '47%', flexGrow: 1, gap: 4 },
  statValue: { color: colors.text, fontSize: 30, fontWeight: '900' },
  note: { color: colors.textFaint, fontSize: 12, lineHeight: 17 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  catName: { color: colors.text, fontWeight: '700', flexShrink: 1 },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.success },
});
