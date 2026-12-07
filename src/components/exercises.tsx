import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { NORMAL_RATE, playFile, resolveAudio, SLOW_RATE, speak, stopAll } from '@/lib/audio';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';
import type { Phrase } from '@/lib/types';
import { useVoiceRecorder } from '@/lib/useVoiceRecorder';
import { checkAnswer, normalizeWord, tokenize, type CheckResult, type Segment } from '@/lib/validator';

import { PhraseText } from './PhraseText';
import { Button, IconButton } from './ui';

type ExerciseProps = {
  phrase: Phrase;
  /** All saved phrases, used e.g. for distractor words. */
  all: Phrase[];
  onAnswered: (correct: boolean) => void;
};

function Prompt({ label, text }: { label: string; text: string }) {
  return (
    <View style={styles.prompt}>
      <Text style={styles.promptLabel}>{label}</Text>
      <Text style={styles.promptText}>{text}</Text>
    </View>
  );
}

function ListenRow({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <IconButton icon="volume-high" label="Ouvir" onPress={() => speak(text, NORMAL_RATE)} />
      <IconButton icon="volume-low" label="Lento" badge="0.75" onPress={() => speak(text, SLOW_RATE)} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// 1. Escrita exata (active recall)
// ---------------------------------------------------------------------------

export function WriteExercise({ phrase, onAnswered }: ExerciseProps) {
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);

  const check = () => {
    if (!typed.trim() || result) return;
    const r = checkAnswer(phrase.english, typed);
    setResult(r);
    onAnswered(r.correct);
    if (r.correct) speak(phrase.english);
  };

  return (
    <View style={styles.body}>
      <Prompt label="Escreva em inglês" text={phrase.portuguese} />
      <ListenRow text={phrase.english} />
      <TextInput
        value={typed}
        onChangeText={setTyped}
        editable={!result}
        placeholder="Digite a frase em inglês…"
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        multiline
        onSubmitEditing={check}
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        style={[inputStyle, { minHeight: 64, fontSize: 18 }]}
      />
      {!result ? (
        <Button label="Verificar" icon="checkmark" onPress={check} disabled={!typed.trim()} />
      ) : (
        <DiffView result={result} phrase={phrase} />
      )}
    </View>
  );
}

function DiffView({ result, phrase }: { result: CheckResult; phrase: Phrase }) {
  return (
    <View style={{ gap: spacing.md }}>
      <Verdict correct={result.correct} text={result.correct ? 'Perfeito!' : `${Math.round(result.score * 100)}% das palavras certas`} />
      <View style={styles.diff}>
        {result.segments.map((s, i) => (
          <SegmentView key={i} s={s} />
        ))}
      </View>
      {!result.correct && (
        <>
          <View style={styles.legend}>
            <LegendItem color={colors.success} label="certo" />
            <LegendItem color={colors.danger} label="letra errada / sobrando" />
            <LegendItem color={colors.warning} label="faltou" />
          </View>
          <View style={styles.answer}>
            <Text style={styles.promptLabel}>Resposta</Text>
            <PhraseText english={phrase.english} phonetic={phrase.phonetic} />
          </View>
        </>
      )}
    </View>
  );
}

function SegmentView({ s }: { s: Segment }) {
  switch (s.type) {
    case 'ok':
      return <Text style={[styles.word, { color: colors.success }]}>{s.expected}</Text>;
    case 'missing':
      return <Text style={[styles.word, styles.missing]}>{s.expected}</Text>;
    case 'extra':
      return <Text style={[styles.word, styles.extra]}>{s.typed}</Text>;
    case 'typo':
      return (
        <View style={styles.typo}>
          <Text style={styles.word}>
            {s.typedChars.map((c, i) => (
              <Text key={i} style={c.ok ? { color: colors.text } : styles.badChar}>
                {c.ch}
              </Text>
            ))}
          </Text>
          <Text style={styles.typoFix}>
            {s.expectedChars.map((c, i) => (
              <Text key={i} style={c.ok ? undefined : styles.fixChar}>
                {c.ch}
              </Text>
            ))}
          </Text>
        </View>
      );
  }
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>{label}</Text>
    </View>
  );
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

// ---------------------------------------------------------------------------
// 2. Completar a lacuna
// ---------------------------------------------------------------------------

const FALLBACK_WORDS = ['the', 'have', 'every', 'with', 'about', 'would', 'there', 'make', 'going', 'some', 'time', 'work'];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildBlankQuiz(phrase: Phrase, all: Phrase[]) {
  const words = tokenize(phrase.english);
  const candidates = words.map((w, i) => ({ w, i })).filter(({ w }) => normalizeWord(w).length >= 3);
  const pool = candidates.length ? candidates : words.map((w, i) => ({ w, i }));
  const { i: blankIndex } = pool[Math.floor(Math.random() * pool.length)];
  const answer = normalizeWord(words[blankIndex]);

  const vocabulary = new Set<string>();
  for (const p of all) for (const w of tokenize(p.english)) vocabulary.add(normalizeWord(w));
  for (const w of FALLBACK_WORDS) vocabulary.add(w);
  vocabulary.delete(answer);
  // Prefer distractors of similar length: they are harder to rule out.
  const distractors = shuffle([...vocabulary].filter((w) => w.length >= 2))
    .sort((a, b) => Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length))
    .slice(0, 8);
  const options = shuffle([answer, ...shuffle(distractors).slice(0, 3)]);
  return { words, blankIndex, answer, options };
}

export function BlankExercise({ phrase, all, onAnswered }: ExerciseProps) {
  // Drawn once per question (the component is keyed per question).
  const [quiz] = useState(() => buildBlankQuiz(phrase, all));
  const [chosen, setChosen] = useState<string | null>(null);

  const choose = (opt: string) => {
    if (chosen) return;
    setChosen(opt);
    onAnswered(opt === quiz.answer);
    speak(phrase.english);
  };

  return (
    <View style={styles.body}>
      <Prompt label="Complete a lacuna" text={phrase.portuguese} />
      <Text style={styles.blankSentence}>
        {quiz.words.map((w, i) =>
          i === quiz.blankIndex ? (
            <Text key={i} style={[styles.blank, chosen && { color: chosen === quiz.answer ? colors.success : colors.danger }]}>
              {chosen ? w : '_____'}
              {' '}
            </Text>
          ) : (
            <Text key={i}>{w} </Text>
          ),
        )}
      </Text>
      <View style={styles.options}>
        {quiz.options.map((opt) => {
          const isAnswer = opt === quiz.answer;
          const bg = !chosen ? colors.surfaceAlt : isAnswer ? colors.successDim : opt === chosen ? colors.dangerDim : colors.surfaceAlt;
          const border = !chosen ? colors.border : isAnswer ? colors.success : opt === chosen ? colors.danger : colors.border;
          return (
            <Pressable key={opt} onPress={() => choose(opt)} style={[styles.option, { backgroundColor: bg, borderColor: border }]}>
              <Text style={styles.optionText}>{opt}</Text>
            </Pressable>
          );
        })}
      </View>
      {chosen && <Verdict correct={chosen === quiz.answer} text={chosen === quiz.answer ? 'Isso mesmo!' : `Era "${quiz.answer}"`} />}
    </View>
  );
}

// ---------------------------------------------------------------------------
// 3. Treino de fala (shadowing)
// ---------------------------------------------------------------------------

type ShadowStage = 'ready' | 'recording' | 'comparing' | 'grade' | 'done';

export function ShadowExercise({ phrase, onAnswered }: ExerciseProps) {
  const recorder = useVoiceRecorder();
  const [stage, setStage] = useState<ShadowStage>('ready');
  const [attempt, setAttempt] = useState<string | null>(null);
  const [now, setNow] = useState<'attempt' | 'reference' | null>(null);
  const [grade, setGrade] = useState<boolean | null>(null);
  const attemptRef = useRef<string | null>(null);
  const savedVoice = resolveAudio(phrase.audioUri);

  // Throw the practice take away when leaving the question.
  useEffect(
    () => () => {
      stopAll();
      if (attemptRef.current) {
        try {
          new File(attemptRef.current).delete();
        } catch {
          // Temporary file; the OS cleans the cache anyway.
        }
      }
    },
    [],
  );

  const compare = async (uri: string | null) => {
    setStage('comparing');
    if (uri) {
      setNow('attempt');
      await playFile(uri);
    }
    setNow('reference');
    if (savedVoice) await playFile(savedVoice);
    else await speak(phrase.english);
    setNow(null);
    setStage((s) => (s === 'comparing' ? 'grade' : s));
  };

  const toggleRecord = async () => {
    if (stage === 'recording') {
      const uri = await recorder.stop();
      attemptRef.current = uri;
      setAttempt(uri);
      compare(uri);
    } else {
      const ok = await recorder.start(phrase.id);
      if (ok) setStage('recording');
    }
  };

  const grade_ = (correct: boolean) => {
    setGrade(correct);
    setStage('done');
    onAnswered(correct);
  };

  const revealed = stage === 'comparing' || stage === 'grade' || stage === 'done';

  return (
    <View style={styles.body}>
      <Prompt label="Diga em inglês, em voz alta" text={phrase.portuguese} />

      {stage !== 'comparing' && stage !== 'done' && (
        <Pressable
          onPress={toggleRecord}
          style={({ pressed }) => [
            styles.bigMic,
            stage === 'recording' && { backgroundColor: colors.danger },
            { opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={styles.bigMicText}>{stage === 'recording' ? '■  Parar e comparar' : '●  Gravar minha tentativa'}</Text>
        </Pressable>
      )}

      {revealed && (
        <View style={styles.answer}>
          <PhraseText english={phrase.english} phonetic={phrase.phonetic} />
          <Text style={styles.nowPlaying}>
            {now === 'attempt'
              ? '▶ Sua tentativa agora…'
              : now === 'reference'
                ? savedVoice
                  ? '▶ Sua gravação original…'
                  : '▶ Voz nativa…'
                : ' '}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <IconButton icon="refresh" label="Tentativa" disabled={!attempt} onPress={() => attempt && playFile(attempt)} />
            <IconButton icon="person" label="Original" disabled={!savedVoice} onPress={() => savedVoice && playFile(savedVoice)} />
            <IconButton icon="volume-high" label="Nativo" onPress={() => speak(phrase.english)} />
          </View>
        </View>
      )}

      {stage === 'grade' || stage === 'comparing' ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.promptLabel}>Como foi?</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Errei" variant="danger" style={{ flex: 1 }} onPress={() => grade_(false)} />
            <Button label="Acertei" style={{ flex: 1 }} onPress={() => grade_(true)} />
          </View>
        </View>
      ) : null}

      {stage === 'done' && grade !== null && <Verdict correct={grade} text={grade ? 'Boa! Continue assim.' : 'Vamos rever essa mais vezes.'} />}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  prompt: { gap: spacing.xs },
  promptLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  promptText: { color: colors.text, fontSize: 24, fontWeight: '800', lineHeight: 32 },
  diff: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'flex-start',
  },
  word: { fontSize: 19, fontWeight: '700', color: colors.text },
  missing: {
    color: colors.warning,
    borderBottomWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.warning,
    opacity: 0.9,
  },
  extra: { color: colors.danger, textDecorationLine: 'line-through' },
  typo: { alignItems: 'center' },
  badChar: { color: '#fff', backgroundColor: colors.danger },
  typoFix: { color: colors.textMuted, fontSize: 13 },
  fixChar: { color: colors.warning, fontWeight: '800', textDecorationLine: 'underline' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  answer: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  verdict: { borderRadius: radius.md, padding: spacing.md },
  blankSentence: { color: colors.text, fontSize: 22, lineHeight: 34, fontWeight: '600' },
  blank: { color: colors.accent, fontWeight: '800' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { flexGrow: 1, minWidth: '45%', paddingVertical: 14, borderRadius: radius.md, borderWidth: 1, alignItems: 'center' },
  optionText: { color: colors.text, fontSize: 17, fontWeight: '700' },
  bigMic: { backgroundColor: colors.primary, borderRadius: radius.lg, paddingVertical: 22, alignItems: 'center' },
  bigMicText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  nowPlaying: { color: colors.primary, fontSize: 13, fontWeight: '700' },
});
