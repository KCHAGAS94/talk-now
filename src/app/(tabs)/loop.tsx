import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Card, Chip, EmptyState, SectionLabel, Segmented } from '@/components/ui';
import {
  NORMAL_RATE,
  playFile,
  resolveAudio,
  SLOW_RATE,
  speak,
  startBackgroundLoop,
  stopAll,
  stopBackgroundLoop,
  updateBackgroundLoopTitle,
  waitMs,
} from '@/lib/audio';
import { practicePhrases } from '@/lib/course';
import { phoneticParts } from '@/lib/phonetics';
import { getMeta, setMeta } from '@/lib/db';
import { usePhrases } from '@/lib/PhrasesContext';
import { colors, radius, spacing } from '@/lib/theme';
import type { Phrase } from '@/lib/types';

type Mode = 'mine' | 'native' | 'alternate';
type Settings = {
  mode: Mode;
  pauseSec: number;
  repeats: number;
  shuffle: boolean;
  /** Changes each time shuffle is turned on, giving a new random order. */
  shuffleSeed: string;
  slow: boolean;
  categories: string[]; // empty = all
};
type Stage = 'native' | 'mine' | 'pause' | null;

const DEFAULTS: Settings = { mode: 'alternate', pauseSec: 3, repeats: 2, shuffle: false, shuffleSeed: '', slow: false, categories: [] };
const SETTINGS_KEY = 'loopSettings';

/** FNV-1a string hash: gives a stable pseudo-random order for a given shuffle seed. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export default function LoopScreen() {
  const { progress, markPracticed } = usePhrases();
  // Only unlocked content: finished days, the current lesson's day and the user's own phrases.
  const phrases = useMemo(() => practicePhrases(progress, true), [progress]);
  const categories = useMemo(() => [...new Set(phrases.map((p) => p.category))], [phrases]);
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [index, setIndex] = useState(0);
  const [repeat, setRepeat] = useState(1);
  const [stage, setStage] = useState<Stage>(null);
  const [countdown, setCountdown] = useState(0);
  const [playing, setPlaying] = useState(false);

  const runId = useRef(0);
  const settingsRef = useRef(settings);
  const queueRef = useRef<Phrase[]>([]);

  // Load persisted settings once.
  useEffect(() => {
    getMeta(SETTINGS_KEY).then((raw) => {
      if (raw) {
        try {
          setSettings({ ...DEFAULTS, ...JSON.parse(raw) });
        } catch {
          // Corrupt settings: keep defaults.
        }
      }
    });
  }, []);

  const update = (patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      setMeta(SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const selectedCats = settings.categories.filter((c) => categories.includes(c));
  const queue = useMemo(() => {
    const sel = settings.categories.filter((c) => categories.includes(c));
    const pool = sel.length ? phrases.filter((p) => sel.includes(p.category)) : [...phrases];
    // Oldest first, so blocks play in the order they were added.
    pool.sort((a, b) => a.createdAt - b.createdAt);
    if (settings.shuffle) pool.sort((a, b) => hash(a.id + settings.shuffleSeed) - hash(b.id + settings.shuffleSeed));
    return pool;
  }, [phrases, settings.categories, categories, settings.shuffle, settings.shuffleSeed]);

  // The running loop reads these refs, so changes apply from the next phrase on.
  useEffect(() => {
    settingsRef.current = settings;
    queueRef.current = queue;
  }, [settings, queue]);

  const current = queue.length ? queue[index % queue.length] : null;


  const pause = useCallback(() => {
    runId.current++;
    stopBackgroundLoop();
    stopAll();
    setPlaying(false);
    setStage(null);
  }, []);

  const runFrom = useCallback(
    async (start: number) => {
      if (!queueRef.current.length) return;
      const my = ++runId.current;
      const alive = () => runId.current === my;
      await stopAll();
      setPlaying(true);
      markPracticed();
      // Keeps talking with the screen locked; the lock-screen pause button pauses the Loop.
      startBackgroundLoop(queueRef.current[start % queueRef.current.length].english, pause);

      // No plain setTimeout here: it stops firing on Android with the screen locked.
      const sleep = (ms: number, withCountdown: boolean) =>
        waitMs(ms, alive, withCountdown ? setCountdown : undefined);

      for (let i = start; alive(); i++) {
        const q = queueRef.current;
        if (!q.length) {
          // Every queued phrase was removed (e.g. all blocks deselected).
          pause();
          break;
        }
        i %= q.length;
        const p = q[i];
        setIndex(i);
        updateBackgroundLoopTitle(p.english);
        const s = settingsRef.current;
        for (let r = 1; r <= s.repeats && alive(); r++) {
          setRepeat(r);
          const mine = resolveAudio(p.audioUri);
          const rate = s.slow ? SLOW_RATE : NORMAL_RATE;
          if (s.mode === 'native' || (s.mode === 'mine' && !mine) || s.mode === 'alternate') {
            setStage('native');
            await speak(p.english, rate);
          }
          if (alive() && mine && (s.mode === 'mine' || s.mode === 'alternate')) {
            if (s.mode === 'alternate') await sleep(500, false);
            if (!alive()) break;
            setStage('mine');
            await playFile(mine);
          }
          if (!alive()) break;
          if (settingsRef.current.pauseSec > 0) {
            setStage('pause');
            await sleep(settingsRef.current.pauseSec * 1000, true);
          }
        }
      }
    },
    [markPracticed, pause],
  );

  // Tabs stay mounted, so stop the loop when leaving this tab. Locking the screen or
  // leaving the app does NOT pause it: while play is on, it keeps talking.
  useFocusEffect(useCallback(() => pause, [pause]));

  const go = (delta: number) => {
    if (!queue.length) return;
    const next = (index + delta + queue.length) % queue.length;
    setRepeat(1);
    if (playing) runFrom(next);
    else setIndex(next);
  };

  const toggleCategory = (c: string) => {
    const set = new Set(selectedCats);
    if (set.has(c)) set.delete(c);
    else set.add(c);
    update({ categories: [...set] });
  };

  if (phrases.length === 0) {
    return <EmptyState icon="repeat" title="Nada para tocar" text="O loop toca as frases que você já liberou na trilha. Comece o Dia 1 na aba Vocabulário." />;
  }

  const stageLabel =
    stage === 'native'
      ? 'Voz nativa'
      : stage === 'mine'
        ? 'Sua voz'
        : stage === 'pause'
          ? `Sua vez! Repita em voz alta… ${countdown}`
          : 'Pausado';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card style={styles.player}>
        <View style={[styles.stagePill, stage === 'pause' && { backgroundColor: colors.warningDim }]}>
          <Ionicons
            name={stage === 'pause' ? 'mic-outline' : stage ? 'volume-high' : 'pause'}
            size={14}
            color={stage === 'pause' ? colors.warning : colors.primary}
          />
          <Text style={[styles.stageLabel, stage === 'pause' && { color: colors.warning }]}>{stageLabel}</Text>
        </View>

        {current ? (
          <View style={styles.phrase}>
            <HideablePhrase english={current.english} phonetic={current.phonetic} portuguese={current.portuguese} />
          </View>
        ) : (
          <Text style={styles.muted}>Nenhuma frase nas categorias escolhidas.</Text>
        )}

        <Text style={styles.progress}>
          {queue.length ? `Frase ${(index % queue.length) + 1} de ${queue.length}` : '—'}
          {playing && settings.repeats > 1 ? `  ·  repetição ${repeat}/${settings.repeats}` : ''}
        </Text>

        <View style={styles.controls}>
          <RoundButton icon="play-skip-back" onPress={() => go(-1)} />
          <RoundButton icon={playing ? 'pause' : 'play'} big onPress={() => (playing ? pause() : runFrom(index))} disabled={!queue.length} />
          <RoundButton icon="play-skip-forward" onPress={() => go(1)} />
        </View>
      </Card>

      <View style={styles.section}>
        <SectionLabel>Modo de áudio</SectionLabel>
        <Segmented
          value={settings.mode}
          onChange={(mode) => update({ mode })}
          options={[
            { value: 'mine', label: 'Minha voz' },
            { value: 'native', label: 'Nativa' },
            { value: 'alternate', label: 'Alternado' },
          ]}
        />
        <Text style={styles.note}>
          {settings.mode === 'alternate'
            ? 'Nativo → sua gravação. Frases sem gravação tocam só a voz nativa.'
            : settings.mode === 'mine'
              ? 'Frases sem gravação usam a voz nativa.'
              : 'Voz sintetizada do aparelho (en-US).'}
        </Text>
      </View>

      <View style={styles.section}>
        <SectionLabel>Pausa para você repetir</SectionLabel>
        <Segmented
          value={settings.pauseSec}
          onChange={(pauseSec) => update({ pauseSec })}
          options={[0, 2, 3, 5, 8].map((v) => ({ value: v, label: v ? `${v}s` : 'Sem' }))}
        />
      </View>

      <View style={styles.section}>
        <SectionLabel>Repetir cada frase</SectionLabel>
        <Segmented
          value={settings.repeats}
          onChange={(repeats) => update({ repeats })}
          options={[1, 2, 3].map((v) => ({ value: v, label: `${v}x` }))}
        />
      </View>

      <Card style={{ gap: spacing.md }}>
        <ToggleRow label="Ordem aleatória" value={settings.shuffle} onChange={(shuffle) => update({ shuffle, shuffleSeed: Math.random().toString(36).slice(2) })}
        />
        <ToggleRow label="Voz nativa lenta (0.75)" value={settings.slow} onChange={(slow) => update({ slow })} />
      </Card>

      <View style={styles.section}>
        <SectionLabel>Blocos na fila {selectedCats.length ? `(${queue.length} frases)` : '(todos)'}</SectionLabel>
        <View style={styles.chips}>
          <Chip label="Todos" selected={selectedCats.length === 0} onPress={() => update({ categories: [] })} />
          {categories.map((c) => (
            <Chip key={c} label={c} selected={selectedCats.includes(c)} onPress={() => toggleCategory(c)} />
          ))}
        </View>
      </View>

      <Text style={styles.note}>
        Para economizar bateria, o loop pausa ao sair do app, bloquear a tela ou trocar de aba.
      </Text>
    </ScrollView>
  );
}

type Part = 'phonetic' | 'english' | 'portuguese';
const PART_NAME: Record<Part, string> = { phonetic: 'fonética', english: 'inglês', portuguese: 'tradução' };

/**
 * Phonetic → English → Portuguese, each one hidden/shown with a tap; the eye hides or shows
 * all three. What is hidden stays hidden for the next phrases (listening practice).
 */
function HideablePhrase({ english, phonetic, portuguese }: { english: string; phonetic?: string; portuguese: string }) {
  const [hidden, setHidden] = useState<Record<Part, boolean>>({ phonetic: false, english: false, portuguese: false });
  const parts: Part[] = phonetic ? ['phonetic', 'english', 'portuguese'] : ['english', 'portuguese'];
  const allHidden = parts.every((p) => hidden[p]);

  const toggle = (p: Part) => setHidden((h) => ({ ...h, [p]: !h[p] }));
  const toggleAll = () => setHidden({ phonetic: !allHidden, english: !allHidden, portuguese: !allHidden });

  const text: Record<Part, string> = { phonetic: phoneticParts(phonetic ?? '', english), english, portuguese };
  const style: Record<Part, object> = { phonetic: styles.hpPhonetic, english: styles.hpEnglish, portuguese: styles.hpPortuguese };

  return (
    <View style={styles.hp}>
      {parts.map((p) => (
        <Pressable
          key={p}
          onPress={() => toggle(p)}
          hitSlop={6}
          accessibilityLabel={hidden[p] ? `Mostrar ${PART_NAME[p]}` : `Esconder ${PART_NAME[p]}`}
          style={({ pressed }) => [styles.hpItem, pressed && { opacity: 0.6 }]}
        >
          {hidden[p] ? (
            <View style={[styles.hpHidden, p === 'english' && styles.hpHiddenBig]}>
              <Ionicons name="eye-off-outline" size={16} color={colors.textFaint} />
              <Text style={styles.hpHiddenText}>{PART_NAME[p]}</Text>
            </View>
          ) : (
            <Text style={[style[p], styles.center]}>{text[p]}</Text>
          )}
        </Pressable>
      ))}
      <Pressable
        onPress={toggleAll}
        hitSlop={8}
        style={({ pressed }) => [styles.hpAll, pressed && { opacity: 0.6 }]}
        accessibilityLabel={allHidden ? 'Mostrar tudo' : 'Esconder tudo'}
      >
        <Ionicons name={allHidden ? 'eye-outline' : 'eye-off-outline'} size={16} color={colors.primary} />
        <Text style={styles.hpAllText}>{allHidden ? 'Mostrar tudo' : 'Esconder tudo'}</Text>
      </Pressable>
    </View>
  );
}

function RoundButton({
  icon,
  onPress,
  big,
  disabled,
}: {
  icon: 'play' | 'pause' | 'play-skip-back' | 'play-skip-forward';
  onPress: () => void;
  big?: boolean;
  disabled?: boolean;
}) {
  const size = big ? 76 : 52;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: big ? colors.primary : colors.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={big ? 36 : 24} color={big ? '#fff' : colors.text} style={icon === 'play' ? { marginLeft: 4 } : undefined} />
    </Pressable>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: colors.text, fontSize: 15 }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.border }} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Hideable phrase (same sizes as PhraseText "xl").
  hp: { gap: 14, alignItems: 'center', alignSelf: 'stretch' },
  hpItem: { alignSelf: 'stretch', alignItems: 'center' },
  center: { textAlign: 'center' },
  hpPhonetic: { color: colors.accent, fontStyle: 'italic', fontSize: 22 },
  hpEnglish: { color: colors.text, fontSize: 36, lineHeight: 44, fontWeight: '800' },
  hpPortuguese: { color: colors.textMuted, fontSize: 20 },
  hpHidden: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  hpHiddenBig: { paddingVertical: 14, paddingHorizontal: spacing.xl },
  hpHiddenText: { color: colors.textFaint, fontSize: 13, fontWeight: '700' },
  hpAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryDim,
  },
  hpAllText: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  container: { padding: spacing.lg, gap: spacing.xl, paddingBottom: 48 },
  player: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xl },
  stagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryDim,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  stageLabel: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  phrase: { minHeight: 180, justifyContent: 'center', paddingHorizontal: spacing.sm },
  muted: { color: colors.textMuted, textAlign: 'center' },
  progress: { color: colors.textFaint, fontSize: 13 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  section: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { color: colors.textFaint, fontSize: 12, lineHeight: 17, marginTop: spacing.xs },
});
