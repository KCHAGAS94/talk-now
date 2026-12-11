import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import type { PlayingKind } from '@/components/PhraseCard';

import { playFile, resolveAudio, speak, stopAll } from './audio';
import { usePhrases } from './PhrasesContext';
import type { Phrase } from './types';
import { useSpeechRecorder } from './useSpeechRecorder';

/**
 * Everything a list of PhraseCards needs: record (tap or hold), play own voice,
 * native TTS, and which card is busy. Audio stops when the screen loses focus.
 */
export function usePhraseCardAudio() {
  const { attachRecording } = usePhrases();
  const [playing, setPlaying] = useState<{ id: string; kind: PlayingKind } | null>(null);
  // Records and transcribes at once; the text shows under the phrase (green = right, red = different).
  const recorder = useSpeechRecorder(
    useCallback((id: string, uri: string, heard: string | null) => void attachRecording(id, uri, heard), [attachRecording]),
  );
  const recordingFor = useRef<string | null>(null);
  const holdMode = useRef(false);

  useFocusEffect(
    useCallback(
      () => () => {
        stopAll();
        setPlaying(null);
      },
      [],
    ),
  );

  const finishRecording = useCallback(async () => {
    recordingFor.current = null;
    await recorder.stop();
  }, [recorder]);

  const startRecording = useCallback(
    async (p: Phrase) => {
      setPlaying(null);
      recordingFor.current = p.id;
      const ok = await recorder.start(p.id);
      if (!ok) recordingFor.current = null;
    },
    [recorder],
  );

  const onRecordTap = useCallback(
    (p: Phrase) => {
      if (recorder.isRecording || recordingFor.current) finishRecording();
      else startRecording(p);
    },
    [recorder.isRecording, finishRecording, startRecording],
  );

  const onRecordHoldStart = useCallback(
    (p: Phrase) => {
      if (recorder.isRecording || recordingFor.current) return;
      holdMode.current = true;
      startRecording(p);
    },
    [recorder.isRecording, startRecording],
  );

  const onRecordHoldEnd = useCallback(() => {
    if (!holdMode.current) return;
    holdMode.current = false;
    finishRecording();
  }, [finishRecording]);

  const run = useCallback(
    async (p: Phrase, kind: PlayingKind, task: () => Promise<void>) => {
      if (playing?.id === p.id && playing.kind === kind) {
        await stopAll();
        setPlaying(null);
        return;
      }
      setPlaying({ id: p.id, kind });
      await task();
      setPlaying((cur) => (cur?.id === p.id && cur.kind === kind ? null : cur));
    },
    [playing],
  );

  const onPlayMine = useCallback(
    (p: Phrase) => {
      const uri = resolveAudio(p.audioUri);
      if (uri) run(p, 'mine', () => playFile(uri));
    },
    [run],
  );

  const onSpeak = useCallback(
    (p: Phrase, rate: number) => run(p, 'tts', () => speak(p.english, rate)),
    [run],
  );

  const onEdit = useCallback((p: Phrase) => router.push({ pathname: '/phrase-form', params: { id: p.id } }), []);

  /** Props to spread on a PhraseCard for phrase `p`. */
  const cardProps = (p: Phrase) => ({
    phrase: p,
    hasAudio: !!resolveAudio(p.audioUri),
    recording: recorder.activeKey === p.id,
    playing: playing?.id === p.id ? playing.kind : null,
    onRecordTap,
    onRecordHoldStart,
    onRecordHoldEnd,
    onPlayMine,
    onSpeak,
    onEdit,
  });

  return { cardProps };
}
