import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { playFile, resolveAudio, speak, stopAll } from '@/lib/audio';
import { colors, inputStyle, radius, spacing } from '@/lib/theme';
import { visibleParts, type Phrase } from '@/lib/types';
import { useSpeechRecorder } from '@/lib/useSpeechRecorder';
import { useVoiceRecorder } from '@/lib/useVoiceRecorder';
import { checkAnswer, normalizeWord, tokenize, type CheckResult, type Segment } from '@/lib/validator';

import { HeardText } from './HeardText';
import { NativeButton } from './NativeButton';
import { PhraseText } from './PhraseText';
import { Button, IconButton } from './ui';

export type ExerciseProps = {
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

/** Audio buttons: the user's own recording (if any) and the native voice (hold to change speed). */
export function ListenRow({
  phrase,
  showMine = true,
  onPlayed,
}: {
  phrase: Phrase;
  showMine?: boolean;
  /** Called whenever any of the buttons is pressed. */
  onPlayed?: () => void;
}) {
  const mine = showMine ? resolveAudio(phrase.audioUri) : null;
  const play = (task: () => void) => {
    onPlayed?.();
    task();
  };
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {showMine && (
        <IconButton icon="person" label="Minha voz" disabled={!mine} onPress={() => mine && play(() => playFile(mine))} />
      )}
      <NativeButton onPlay={(rate) => play(() => speak(phrase.english, rate))} />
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
// Typed-answer checking (shared by "Escrita exata" and the level-4 dictation)
// ---------------------------------------------------------------------------

function DiffView({ result, phrase }: { result: CheckResult; phrase: Phrase }) {
  return (
    <View style={{ gap: spacing.md }}>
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

/**
 * Text field + "Verificar" + word/letter diff. `onResult` fires once per attempt;
 * with `allowRetry` the user can try again after a wrong answer.
 */
export function DictationBox({
  phrase,
  onResult,
  allowRetry,
  placeholder = 'Digite a frase em inglês…',
  successText = 'Perfeito!',
}: {
  phrase: Phrase;
  onResult: (correct: boolean) => void;
  allowRetry?: boolean;
  placeholder?: string;
  successText?: string;
}) {
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);
  // Captured when checking: the phrase's level (and so the props) may change right after.
  const [message, setMessage] = useState(successText);

  const check = () => {
    if (!typed.trim() || result) return;
    const r = checkAnswer(phrase.english, typed);
    setResult(r);
    setMessage(successText);
    onResult(r.correct);
    if (r.correct) speak(phrase.english);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <TextInput
        value={typed}
        onChangeText={setTyped}
        editable={!result}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        multiline
        onSubmitEditing={check}
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        style={[inputStyle, { minHeight: 56, fontSize: 18 }]}
      />
      {!result ? (
        <Button label="Verificar" icon="checkmark" onPress={check} disabled={!typed.trim()} />
      ) : (
        <>
          <Verdict
            correct={result.correct}
            text={result.correct ? message : `${Math.round(result.score * 100)}% das palavras certas`}
          />
          <DiffView result={result} phrase={phrase} />
          {allowRetry && !result.correct && (
            <Button
              label="Tentar de novo"
              icon="refresh"
              variant="secondary"
              onPress={() => {
                setResult(null);
                setTyped('');
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Record an attempt, then hear it next to the reference
// ---------------------------------------------------------------------------

type CompareStage = 'ready' | 'recording' | 'comparing' | 'compared';

function useRecordCompare(phrase: Phrase) {
  const recorder = useVoiceRecorder();
  const [stage, setStage] = useState<CompareStage>('ready');
  const [attempt, setAttempt] = useState<string | null>(null);
  const [now, setNow] = useState<'attempt' | 'reference' | null>(null);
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
    setStage('compared');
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

  return { stage, attempt, now, savedVoice, toggleRecord };
}

function RecordCompare({ phrase, rc, label = 'Gravar minha tentativa' }: { phrase: Phrase; rc: ReturnType<typeof useRecordCompare>; label?: string }) {
  const { stage, attempt, now, savedVoice, toggleRecord } = rc;
  return (
    <View style={{ gap: spacing.md }}>
      {(stage === 'ready' || stage === 'recording' || stage === 'compared') && (
        <Pressable
          onPress={toggleRecord}
          style={({ pressed }) => [
            styles.bigMic,
            stage === 'recording' && { backgroundColor: colors.danger },
            stage === 'compared' && { backgroundColor: colors.surfaceAlt },
            { opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={styles.bigMicText}>
            {stage === 'recording' ? '■  Parar e comparar' : stage === 'compared' ? '●  Gravar de novo' : `●  ${label}`}
          </Text>
        </Pressable>
      )}
      {(stage === 'comparing' || stage === 'compared') && (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.nowPlaying}>
            {now === 'attempt'
              ? '▶ Sua tentativa agora…'
              : now === 'reference'
                ? savedVoice
                  ? '▶ Sua gravação original…'
                  : '▶ Voz nativa…'
                : 'Compare as duas versões:'}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <IconButton icon="refresh" label="Tentativa" disabled={!attempt} onPress={() => attempt && playFile(attempt)} />
            <IconButton icon="person" label="Original" disabled={!savedVoice} onPress={() => savedVoice && playFile(savedVoice)} />
            <NativeButton onPlay={(rate) => speak(phrase.english, rate)} />
          </View>
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Lesson steps (the course path). Each level has its own exercise.
// ---------------------------------------------------------------------------

/** Shows the phrase as the level allows, with audio and "record my voice". Calls onReady after the first listen. */
export function PresentStep({
  phrase,
  level,
  onReady,
  onRecorded,
}: {
  phrase: Phrase;
  level: number;
  onReady: () => void;
  /** Saves a new recording of the user's voice for this phrase, with the recognized text when available. */
  onRecorded: (tempUri: string, heard: string | null) => void;
}) {
  const vis = visibleParts(level);
  const [revealed, setRevealed] = useState(false);
  // Records and transcribes; the text shows below (green = right, red = different).
  const recorder = useSpeechRecorder((_key, uri, heard) => onRecorded(uri, heard));
  const show = revealed ? { english: true, phonetic: true, portuguese: true } : vis;
  const hidesSomething = !vis.english || !vis.phonetic || !vis.portuguese;

  // Play the native voice right away, like Duolingo does for new items.
  useEffect(() => {
    speak(phrase.english).then(onReady);
    return () => {
      stopAll();
    };
    // Only on mount: the step is keyed per phrase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleRecord = async () => {
    if (recorder.isRecording) await recorder.stop();
    else await recorder.start(phrase.id);
  };

  return (
    <View style={styles.body}>
      <Text style={styles.promptLabel}>Nova frase</Text>
      <View style={[styles.answer, { paddingVertical: spacing.xl }]}>
        {show.english ? (
          <PhraseText
            size="xl"
            english={phrase.english}
            phonetic={show.phonetic ? phrase.phonetic : undefined}
            portuguese={show.portuguese ? phrase.portuguese : undefined}
          />
        ) : (
          <Text style={[styles.promptText, { textAlign: 'center' }]}>🎧 Só áudio</Text>
        )}
        {hidesSomething && (
          <Text style={[styles.reveal, { textAlign: 'center' }]} onPress={() => setRevealed((r) => !r)}>
            {revealed ? 'Ocultar' : 'Revelar'}
          </Text>
        )}
      </View>
      <ListenRow phrase={phrase} onPlayed={onReady} />
      <Pressable
        onPress={toggleRecord}
        style={({ pressed }) => [
          styles.bigMic,
          { backgroundColor: recorder.isRecording ? colors.danger : colors.surfaceAlt, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Text style={styles.bigMicText}>
          {recorder.isRecording ? '■  Parar e salvar' : resolveAudio(phrase.audioUri) ? '●  Regravar minha voz' : '●  Gravar minha voz'}
        </Text>
      </Pressable>
      {!!phrase.heard && !recorder.isRecording && <HeardText heard={phrase.heard} english={phrase.english} />}
    </View>
  );
}

function shuffleOnce<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Level 2: English + phonetic are shown; pick the right meaning among 4. */
export function MeaningExercise({ phrase, all, onAnswered }: ExerciseProps) {
  const [options] = useState(() => {
    const others = [...new Set(all.filter((p) => p.id !== phrase.id).map((p) => p.portuguese))].filter(
      (pt) => pt !== phrase.portuguese,
    );
    return shuffleOnce([phrase.portuguese, ...shuffleOnce(others).slice(0, 3)]);
  });
  const [chosen, setChosen] = useState<string | null>(null);

  const choose = (opt: string) => {
    if (chosen) return;
    setChosen(opt);
    onAnswered(opt === phrase.portuguese);
  };

  return (
    <View style={styles.body}>
      <Text style={styles.promptLabel}>O que significa?</Text>
      <View style={styles.answer}>
        <PhraseText english={phrase.english} phonetic={phrase.phonetic} />
      </View>
      <ListenRow phrase={phrase} />
      <View style={{ gap: spacing.sm }}>
        {options.map((opt) => {
          const isAnswer = opt === phrase.portuguese;
          const bg = !chosen ? colors.surfaceAlt : isAnswer ? colors.successDim : opt === chosen ? colors.dangerDim : colors.surfaceAlt;
          const border = !chosen ? colors.border : isAnswer ? colors.success : opt === chosen ? colors.danger : colors.border;
          return (
            <Pressable key={opt} onPress={() => choose(opt)} style={[styles.optionRow, { backgroundColor: bg, borderColor: border }]}>
              <Text style={styles.optionRowText}>{opt}</Text>
            </Pressable>
          );
        })}
      </View>
      {chosen && <Verdict correct={chosen === phrase.portuguese} text={chosen === phrase.portuguese ? 'Isso mesmo!' : 'Não foi dessa vez.'} />}
    </View>
  );
}

/** Level 3: only the English text. Say it, compare with the reference, then self-assess. */
export function SpeakExercise({ phrase, onAnswered }: ExerciseProps) {
  const rc = useRecordCompare(phrase);
  const [grade, setGrade] = useState<boolean | null>(null);
  const [revealed, setRevealed] = useState(false);
  const compared = rc.stage === 'comparing' || rc.stage === 'compared';

  const answer = (correct: boolean) => {
    if (grade !== null) return;
    setGrade(correct);
    onAnswered(correct);
  };

  return (
    <View style={styles.body}>
      <Text style={styles.promptLabel}>Leia em voz alta</Text>
      <View style={styles.answer}>
        <PhraseText english={phrase.english} portuguese={revealed ? phrase.portuguese : undefined} phonetic={revealed ? phrase.phonetic : undefined} />
        {!revealed && (
          <Text style={styles.reveal} onPress={() => setRevealed(true)}>
            Revelar fonética e tradução
          </Text>
        )}
      </View>
      <RecordCompare phrase={phrase} rc={rc} label="Gravar e comparar" />
      {grade === null && compared && (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.promptLabel}>Sua pronúncia ficou parecida?</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Ainda não" variant="danger" style={{ flex: 1 }} onPress={() => answer(false)} />
            <Button label="Sim" style={{ flex: 1 }} onPress={() => answer(true)} />
          </View>
        </View>
      )}
      {grade === null && !compared && rc.stage !== 'recording' && (
        <Text style={[styles.reveal, { textAlign: 'center' }]} onPress={() => answer(true)}>
          Não posso falar agora
        </Text>
      )}
      {grade !== null && <Verdict correct={grade} text={grade ? 'Boa pronúncia!' : 'Ela volta no fim da lição.'} />}
    </View>
  );
}

/** Level 4: no text at all. Listen and type the exact sentence. */
export function DictationExercise({ phrase, onAnswered }: ExerciseProps) {
  const [result, setResult] = useState<boolean | null>(null);

  useEffect(() => {
    speak(phrase.english);
    return () => {
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.body}>
      <Prompt label="Ouça e escreva em inglês" text="🎧" />
      <ListenRow phrase={phrase} />
      <DictationBox
        phrase={phrase}
        onResult={(correct) => {
          if (result !== null) return;
          setResult(correct);
          onAnswered(correct);
        }}
      />
      {result !== null && <Text style={styles.goal}>{phrase.portuguese}</Text>}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Free mode 1. Escrita exata (active recall)
// ---------------------------------------------------------------------------

export function WriteExercise({ phrase, onAnswered }: ExerciseProps) {
  const [answered, setAnswered] = useState(false);
  return (
    <View style={styles.body}>
      <Prompt label="Escreva em inglês" text={phrase.portuguese} />
      <ListenRow phrase={phrase} showMine={false} />
      <DictationBox
        phrase={phrase}
        onResult={(correct) => {
          if (answered) return;
          setAnswered(true);
          onAnswered(correct);
        }}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Free mode 2. Completar a lacuna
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
              {chosen ? w : '_____'}{' '}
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

/** Lesson days: same blank, but the word is typed (active recall) instead of picked from options. */
export function BlankTypeExercise({ phrase, all, onAnswered }: ExerciseProps) {
  const [quiz] = useState(() => buildBlankQuiz(phrase, all));
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState<boolean | null>(null);

  const check = () => {
    if (checked !== null || !typed.trim()) return;
    // Case, punctuation and curly apostrophes don't matter ("Are" = "are", "don’t" = "don't").
    const ok = normalizeWord(typed.trim()) === quiz.answer;
    setChecked(ok);
    onAnswered(ok);
    speak(phrase.english);
  };

  return (
    <View style={styles.body}>
      <Prompt label="Escreva a palavra que falta" text={phrase.portuguese} />
      <Text style={styles.blankSentence}>
        {quiz.words.map((w, i) =>
          i === quiz.blankIndex ? (
            <Text key={i} style={[styles.blank, checked !== null && { color: checked ? colors.success : colors.danger }]}>
              {checked !== null ? w : '_'.repeat(Math.max(3, quiz.answer.length))}{' '}
            </Text>
          ) : (
            <Text key={i}>{w} </Text>
          ),
        )}
      </Text>
      <TextInput
        value={typed}
        onChangeText={setTyped}
        onSubmitEditing={check}
        editable={checked === null}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        placeholder="Digite a palavra…"
        placeholderTextColor={colors.textFaint}
        style={[
          inputStyle,
          styles.blankInput,
          checked !== null && { borderColor: checked ? colors.success : colors.danger },
        ]}
      />
      {checked === null ? (
        <Button label="Verificar" icon="checkmark" onPress={check} disabled={!typed.trim()} />
      ) : (
        <Verdict correct={checked} text={checked ? 'Isso mesmo!' : `Era "${quiz.answer}"`} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Free mode 3. Treino de fala (shadowing)
// ---------------------------------------------------------------------------

export function ShadowExercise({ phrase, onAnswered }: ExerciseProps) {
  const rc = useRecordCompare(phrase);
  const [grade, setGrade] = useState<boolean | null>(null);
  const revealed = rc.stage === 'comparing' || rc.stage === 'compared';

  const answer = (correct: boolean) => {
    setGrade(correct);
    onAnswered(correct);
  };

  return (
    <View style={styles.body}>
      <Prompt label="Diga em inglês, em voz alta" text={phrase.portuguese} />
      <RecordCompare phrase={phrase} rc={rc} />
      {revealed && (
        <View style={styles.answer}>
          <PhraseText english={phrase.english} phonetic={phrase.phonetic} />
        </View>
      )}
      {revealed && grade === null && (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.promptLabel}>Como foi?</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Errei" variant="danger" style={{ flex: 1 }} onPress={() => answer(false)} />
            <Button label="Acertei" style={{ flex: 1 }} onPress={() => answer(true)} />
          </View>
        </View>
      )}
      {grade !== null && <Verdict correct={grade} text={grade ? 'Boa! Continue assim.' : 'Vamos rever essa mais vezes.'} />}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  prompt: { gap: spacing.xs },
  promptLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  promptText: { color: colors.text, fontSize: 24, fontWeight: '800', lineHeight: 32 },
  levelName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  goal: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  reveal: { color: colors.primary, fontWeight: '700', fontSize: 14 },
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
  blankInput: { fontSize: 20, fontWeight: '700' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { flexGrow: 1, minWidth: '45%', paddingVertical: 14, borderRadius: radius.md, borderWidth: 1, alignItems: 'center' },
  optionText: { color: colors.text, fontSize: 17, fontWeight: '700' },
  optionRow: { paddingVertical: 14, paddingHorizontal: spacing.lg, borderRadius: radius.md, borderWidth: 1 },
  optionRowText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  bigMic: { backgroundColor: colors.primary, borderRadius: radius.lg, paddingVertical: 20, alignItems: 'center' },
  bigMicText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  nowPlaying: { color: colors.primary, fontSize: 13, fontWeight: '700' },
});
