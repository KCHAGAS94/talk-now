import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { speak, stopAll } from '@/lib/audio';
import type { LessonItem } from '@/lib/courseLessons';
import { answerText, spokenMatches, typedMatches, type Question } from '@/lib/coursePractice';
import { getNativeSpeed } from '@/lib/nativeSpeed';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';
import { useDictation } from '@/lib/useDictation';

import { Button } from './ui';

export type CourseExerciseProps = {
  q: Question;
  /** Alphabet lesson: the answer is the letter itself. */
  letter: boolean;
  /** "Praticar" lets the user skip speaking ("Não posso falar agora"); the challenge doesn't. */
  allowSkip: boolean;
  onAnswered: (correct: boolean) => void;
};

/** One question of the "Praticar"/"Desafio" round (the parent keys it by question id). */
export function CourseExercise(props: CourseExerciseProps) {
  const { q } = props;
  switch (q.kind) {
    case 'listen':
      return <ChooseExercise {...props} item={q.item} options={q.options} listen />;
    case 'meaning':
      return <ChooseExercise {...props} item={q.item} options={q.options} />;
    case 'speak':
      return <SpeakItemExercise {...props} item={q.item} />;
    case 'write':
      return <WriteItemExercise {...props} item={q.item} />;
    case 'match':
      return <MatchExercise {...props} items={q.items} />;
    case 'order':
      return <OrderExercise {...props} items={q.items} />;
  }
}

/** Best challenge result of a lesson: ★★☆. */
export function Stars({ count, size = 16 }: { count: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={`${count} de 3 estrelas`}>
      {[0, 1, 2].map((i) => (
        <Ionicons key={i} name={i < count ? 'star' : 'star-outline'} size={size} color={i < count ? colors.warning : colors.textFaint} />
      ))}
    </View>
  );
}

const say = (item: LessonItem) => speak(item.say, getNativeSpeed(), 'en');
const shown = (item: LessonItem, letter: boolean) => (letter ? item.label : answerText(item));

/** Plays the word once when the question opens; stops when it closes. */
function useAutoPlay(item: LessonItem | null) {
  useEffect(() => {
    if (item) void say(item);
    return () => {
      void stopAll();
    };
    // Only on mount: the exercise is keyed per question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function Title({ children }: { children: string }) {
  return <Text style={styles.title}>{children}</Text>;
}

function Verdict({ correct, text }: { correct: boolean; text: string }) {
  return (
    <View style={[styles.verdict, { backgroundColor: correct ? colors.successDim : colors.dangerDim }]}>
      <Text style={{ color: correct ? colors.success : colors.danger, fontWeight: '800', fontSize: 16 }}>
        {correct ? '✓ ' : '✗ '}
        {text}
      </Text>
    </View>
  );
}

/** The answer with how it sounds, shown after answering. */
function Answer({ item, letter }: { item: LessonItem; letter: boolean }) {
  return (
    <Pressable onPress={() => say(item)} style={styles.answer} accessibilityLabel={`Ouvir ${item.say}`}>
      <View style={{ flex: 1 }}>
        <Text style={styles.answerText}>{shown(item, letter)}</Text>
        <Text style={styles.phonetic}>({item.phonetic})</Text>
        {!!item.pt && <Text style={styles.pt}>{item.pt}</Text>}
      </View>
      <Ionicons name="volume-high" size={20} color={colors.primary} />
    </Pressable>
  );
}

/** What the item means, without its English: color sample, Portuguese, the digit, or (letters) the sound. */
function Cue({ item, letter, size = 'big' }: { item: LessonItem; letter: boolean; size?: 'big' | 'small' }) {
  const big = size === 'big';
  if (item.swatch)
    return <View style={[styles.swatch, big ? styles.swatchBig : styles.swatchSmall, { backgroundColor: item.swatch }]} />;
  const text = letter ? `(${item.phonetic})` : item.pt || item.label;
  return <Text style={[big ? styles.cueBig : styles.cueSmall, letter && { color: colors.accent }]}>{text}</Text>;
}

function ListenButton({ item }: { item: LessonItem }) {
  return (
    <Pressable onPress={() => say(item)} style={({ pressed }) => [styles.listen, pressed && { opacity: 0.7 }]} accessibilityLabel="Ouvir de novo">
      <Ionicons name="volume-high" size={40} color="#fff" />
    </Pressable>
  );
}

type OptionState = 'idle' | 'right' | 'wrong' | 'dim';

function OptionButton({ label, state, onPress }: { label: string; state: OptionState; onPress: () => void }) {
  const bg = state === 'right' ? colors.successDim : state === 'wrong' ? colors.dangerDim : colors.surfaceAlt;
  const border = state === 'right' ? colors.success : state === 'wrong' ? colors.danger : colors.border;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.option, { backgroundColor: bg, borderColor: border }, state === 'dim' && { opacity: 0.5 }, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Ouça e escolha / O que é isso em inglês?
// ---------------------------------------------------------------------------

function ChooseExercise({
  item,
  options,
  letter,
  listen,
  onAnswered,
}: CourseExerciseProps & { item: LessonItem; options: LessonItem[]; listen?: boolean }) {
  const [chosen, setChosen] = useState<LessonItem | null>(null);
  useAutoPlay(listen ? item : null);
  const right = chosen ? answerText(chosen) === answerText(item) : false;

  const choose = (opt: LessonItem) => {
    if (chosen) return;
    setChosen(opt);
    onAnswered(answerText(opt) === answerText(item));
    if (!listen) void say(item);
  };

  return (
    <View style={styles.body}>
      <Title>{listen ? 'Ouça e escolha' : letter ? 'Qual letra tem este som?' : 'Como se diz em inglês?'}</Title>
      <View style={styles.stage}>{listen ? <ListenButton item={item} /> : <Cue item={item} letter={letter} />}</View>
      <View style={styles.options}>
        {options.map((opt) => {
          const isAnswer = answerText(opt) === answerText(item);
          const state: OptionState = !chosen ? 'idle' : isAnswer ? 'right' : opt === chosen ? 'wrong' : 'dim';
          return <OptionButton key={answerText(opt)} label={shown(opt, letter)} state={state} onPress={() => choose(opt)} />;
        })}
      </View>
      {chosen && (
        <>
          <Verdict correct={right} text={right ? 'Isso mesmo!' : 'Era esta:'} />
          <Answer item={item} letter={letter} />
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Fale em inglês (speech recognition, 2 tries)
// ---------------------------------------------------------------------------

function SpeakItemExercise({ item, letter, allowSkip, onAnswered }: CourseExerciseProps & { item: LessonItem }) {
  const dictation = useDictation();
  const [heard, setHeard] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const done = result !== null;

  const finish = (correct: boolean) => {
    setResult(correct);
    onAnswered(correct);
    void say(item);
  };

  const onHeard = (text: string) => {
    setHeard(text);
    if (spokenMatches(item, text, letter)) return finish(true);
    const n = tries + 1;
    setTries(n);
    if (n >= 2) finish(false);
  };

  const toggle = () => {
    if (dictation.listening) dictation.stop();
    else void dictation.start('en', onHeard);
  };

  return (
    <View style={styles.body}>
      <Title>{letter ? 'Diga o nome desta letra' : 'Fale em inglês'}</Title>
      <View style={styles.stage}>
        {letter ? <Text style={styles.cueBig}>{item.label}</Text> : <Cue item={item} letter={letter} />}
      </View>
      {!done && (
        <Pressable
          onPress={toggle}
          style={({ pressed }) => [styles.mic, dictation.listening && { backgroundColor: colors.danger }, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name={dictation.listening ? 'stop' : 'mic'} size={26} color="#fff" />
          <Text style={styles.micText}>{dictation.listening ? 'Ouvindo… toque para parar' : tries ? 'Tentar de novo' : 'Toque e fale'}</Text>
        </Pressable>
      )}
      {!!dictation.partial && <Text style={styles.heard}>“{dictation.partial}”</Text>}
      {!dictation.partial && heard !== null && (
        <Text style={styles.heard}>
          Ouvi: “{heard}”{!done && tries === 1 ? '  ·  Quase! Tente mais uma vez.' : ''}
        </Text>
      )}
      {!done && tries === 1 && (
        <Pressable onPress={() => say(item)} style={styles.hint}>
          <Ionicons name="volume-high" size={16} color={colors.primary} />
          <Text style={styles.link}>Ouvir como se fala</Text>
        </Pressable>
      )}
      {/* Never stuck without a microphone: "Praticar" skips freely, the challenge counts it as a miss. */}
      {!done && !dictation.listening && (
        <Text style={[styles.link, { textAlign: 'center' }]} onPress={() => finish(allowSkip)}>
          {allowSkip ? 'Não posso falar agora' : 'Pular (conta como erro)'}
        </Text>
      )}
      {done && (
        <>
          <Verdict correct={result} text={result ? 'Boa pronúncia!' : 'Ouça e repita:'} />
          <Answer item={item} letter={letter} />
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Ouça e escreva
// ---------------------------------------------------------------------------

function WriteItemExercise({ item, letter, onAnswered }: CourseExerciseProps & { item: LessonItem }) {
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<boolean | null>(null);
  useAutoPlay(item);

  const check = () => {
    if (result !== null || !typed.trim()) return;
    const ok = typedMatches(item, typed, letter);
    setResult(ok);
    onAnswered(ok);
  };

  return (
    <View style={styles.body}>
      <Title>{letter ? 'Ouça e escreva a letra' : 'Ouça e escreva em inglês'}</Title>
      <View style={styles.stage}>
        <ListenButton item={item} />
      </View>
      <TextInput
        value={typed}
        onChangeText={setTyped}
        onSubmitEditing={check}
        editable={result === null}
        autoCapitalize={letter ? 'characters' : 'none'}
        autoCorrect={false}
        spellCheck={false}
        maxLength={letter ? 1 : 40}
        returnKeyType="done"
        placeholder={letter ? 'Letra…' : 'Escreva a palavra (por extenso)…'}
        placeholderTextColor={colors.textFaint}
        style={[inputStyle, styles.input, result !== null && { borderColor: result ? colors.success : colors.danger }]}
      />
      {result === null ? (
        <Button label="Verificar" icon="checkmark" onPress={check} disabled={!typed.trim()} />
      ) : (
        <>
          <Verdict correct={result} text={result ? 'Perfeito!' : 'O certo é:'} />
          <Answer item={item} letter={letter} />
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Ligue os pares
// ---------------------------------------------------------------------------

function useShuffled<T>(items: T[]): T[] {
  const [out] = useState(() => {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  });
  return out;
}

function MatchExercise({ items, letter, onAnswered }: CourseExerciseProps & { items: LessonItem[] }) {
  const left = useShuffled(items);
  const right = useShuffled(items);
  const [picked, setPicked] = useState<{ side: 'l' | 'r'; key: string } | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  // The two cells of a wrong pair, flashed red for a moment.
  const [wrong, setWrong] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const tap = (side: 'l' | 'r', item: LessonItem) => {
    const key = answerText(item);
    if (matched.includes(key) || wrong.length) return;
    if (side === 'l') void say(item);
    if (!picked || picked.side === side) return setPicked({ side, key });
    if (picked.key === key) {
      const now = [...matched, key];
      setMatched(now);
      setPicked(null);
      if (now.length === items.length) onAnswered(mistakes === 0);
      return;
    }
    setMistakes((m) => m + 1);
    setWrong([`${picked.side}:${picked.key}`, `${side}:${key}`]);
    setPicked(null);
    timer.current = setTimeout(() => setWrong([]), 700);
  };

  const cellStyle = (side: 'l' | 'r', key: string) => {
    if (matched.includes(key)) return styles.cellDone;
    if (wrong.includes(`${side}:${key}`)) return styles.cellWrong;
    if (picked?.side === side && picked.key === key) return styles.cellPicked;
    return null;
  };
  const done = matched.length === items.length;

  return (
    <View style={styles.body}>
      <Title>Ligue os pares</Title>
      <View style={styles.matchRow}>
        <View style={styles.matchCol}>
          {left.map((it) => (
            <Pressable key={answerText(it)} onPress={() => tap('l', it)} style={[styles.cell, cellStyle('l', answerText(it))]}>
              <Text style={styles.cellText}>{shown(it, letter)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.matchCol}>
          {right.map((it) => (
            <Pressable key={answerText(it)} onPress={() => tap('r', it)} style={[styles.cell, cellStyle('r', answerText(it))]}>
              <Cue item={it} letter={letter} size="small" />
            </Pressable>
          ))}
        </View>
      </View>
      {done && (
        <Verdict
          correct={mistakes === 0}
          text={mistakes === 0 ? 'Todos certos de primeira!' : `Completo, com ${mistakes} erro${mistakes > 1 ? 's' : ''}.`}
        />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Coloque na ordem
// ---------------------------------------------------------------------------

function OrderExercise({ items, letter, onAnswered }: CourseExerciseProps & { items: LessonItem[] }) {
  const shuffled = useShuffled(items);
  const [placed, setPlaced] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const done = placed === items.length;

  const tap = (item: LessonItem) => {
    const key = answerText(item);
    const index = items.findIndex((i) => answerText(i) === key);
    if (index < placed || done) return;
    if (index === placed) {
      void say(item);
      const n = placed + 1;
      setPlaced(n);
      if (n === items.length) onAnswered(mistakes === 0);
      return;
    }
    setMistakes((m) => m + 1);
    setWrong(key);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setWrong(null), 600);
  };

  return (
    <View style={styles.body}>
      <Title>Toque na ordem certa</Title>
      <Text style={styles.sub}>Do primeiro ao último (como no calendário, no alfabeto ou contando).</Text>
      <View style={styles.slots}>
        {items.map((it, i) => (
          <View key={answerText(it)} style={[styles.slot, i < placed && styles.slotFilled]}>
            <Text style={[styles.slotText, i >= placed && { color: colors.textFaint }]}>{i < placed ? shown(it, letter) : i + 1}</Text>
          </View>
        ))}
      </View>
      <View style={styles.options}>
        {shuffled.map((it) => {
          const key = answerText(it);
          const used = items.findIndex((i) => answerText(i) === key) < placed;
          return (
            <OptionButton
              key={key}
              label={shown(it, letter)}
              state={used ? 'dim' : wrong === key ? 'wrong' : 'idle'}
              onPress={() => tap(it)}
            />
          );
        })}
      </View>
      {done && (
        <Verdict
          correct={mistakes === 0}
          text={mistakes === 0 ? 'Ordem perfeita!' : `Completo, com ${mistakes} erro${mistakes > 1 ? 's' : ''}.`}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  title: { color: colors.text, fontSize: 22, fontWeight: '900' },
  sub: { color: colors.textMuted, fontSize: 14, marginTop: -spacing.sm },
  stage: { alignItems: 'center', justifyContent: 'center', minHeight: 120, paddingVertical: spacing.md },
  cueBig: { color: colors.text, fontSize: 40, fontWeight: '900', textAlign: 'center' },
  cueSmall: { color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  swatch: { borderWidth: 2, borderColor: colors.border },
  swatchBig: { width: 110, height: 110, borderRadius: 55 },
  swatchSmall: { width: 30, height: 30, borderRadius: 15 },
  listen: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { flexGrow: 1, minWidth: '45%', paddingVertical: 16, borderRadius: radius.md, borderWidth: 1, alignItems: 'center' },
  optionText: { color: colors.text, fontSize: 18, fontWeight: '800' },
  verdict: { borderRadius: radius.md, padding: spacing.md },
  answer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  answerText: { color: colors.text, fontSize: 20, fontWeight: '900' },
  phonetic: { color: colors.accent, fontSize: 16, fontStyle: 'italic' },
  pt: { color: colors.textMuted, fontSize: 14 },
  mic: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 20,
  },
  micText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  heard: { color: colors.textMuted, fontSize: 15, textAlign: 'center' },
  hint: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  link: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  input: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  matchRow: { flexDirection: 'row', gap: spacing.sm },
  matchCol: { flex: 1, gap: spacing.sm },
  cell: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  cellText: { color: colors.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  cellPicked: { borderColor: colors.primary, backgroundColor: colors.primaryDim },
  cellWrong: { borderColor: colors.danger, backgroundColor: colors.dangerDim },
  cellDone: { borderColor: colors.success, backgroundColor: colors.successDim, opacity: 0.6 },
  slots: { flexDirection: 'row', gap: spacing.xs },
  slot: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    paddingHorizontal: 2,
  },
  slotFilled: { borderStyle: 'solid', borderColor: colors.success, backgroundColor: colors.successDim },
  slotText: { color: colors.text, fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
