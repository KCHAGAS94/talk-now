import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, AppState, Platform } from 'react-native';

import { stopAll } from './audio';
import { useVoiceRecorder } from './useVoiceRecorder';

/** Called when a recording is finished: the audio file and what the recognizer understood (null = not available). */
export type RecordingDone = (key: string, uri: string, heard: string | null) => void;

function canRecordWithText(): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    return ExpoSpeechRecognitionModule.supportsRecording();
  } catch {
    return false;
  }
}

/**
 * Records the user's voice and, at the same time, turns it into text (English),
 * so the app can show what was understood. Uses the phone's speech recognizer
 * with audio saving (Android 13+). On older phones it falls back to a plain
 * recording without text.
 *
 * `start(key)` / `stop()` like useVoiceRecorder; the result arrives in `onDone`.
 */
export function useSpeechRecorder(onDone: RecordingDone) {
  const [withText] = useState(canRecordWithText);
  const plain = useVoiceRecorder();
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const session = useRef<{ key: string; startedAt: number; text: string; uri: string | null; ended: boolean } | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const finish = useCallback(() => {
    const s = session.current;
    if (!s) return;
    session.current = null;
    setActiveKey(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    const tooShort = Date.now() - s.startedAt < 400;
    if (s.uri && !tooShort) onDoneRef.current(s.key, s.uri, s.text.trim());
  }, []);

  // Events are global: only react while this hook owns a session.
  useSpeechRecognitionEvent('result', (e) => {
    const s = session.current;
    if (s && e.isFinal) s.text = `${s.text} ${e.results[0]?.transcript ?? ''}`.trim();
  });
  useSpeechRecognitionEvent('audioend', (e) => {
    const s = session.current;
    if (!s) return;
    s.uri = e.uri;
    if (s.ended) finish();
  });
  useSpeechRecognitionEvent('end', () => {
    const s = session.current;
    if (!s) return;
    s.ended = true;
    // The file is announced in "audioend"; wait a moment for it if it hasn't come yet.
    if (s.uri) finish();
    else setTimeout(finish, 800);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!session.current) return;
    if (e.error === 'not-allowed') Alert.alert('Microfone', 'Permita o uso do microfone nas configurações do celular.');
  });

  const start = useCallback(
    async (key: string): Promise<boolean> => {
      if (!withText) return plain.start(key);
      if (session.current) return false;
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microfone bloqueado', 'Permita o acesso ao microfone nas configurações do aparelho para gravar.');
        return false;
      }
      await stopAll();
      session.current = { key, startedAt: Date.now(), text: '', uri: null, ended: false };
      setActiveKey(key);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: false,
        continuous: true,
        recordingOptions: { persist: true },
      });
      return true;
    },
    [withText, plain],
  );

  const stop = useCallback(async () => {
    if (!withText) {
      const key = plain.activeKey;
      const uri = await plain.stop();
      if (key && uri) onDoneRef.current(key, uri, null);
      return;
    }
    if (session.current) ExpoSpeechRecognitionModule.stop();
  }, [withText, plain]);

  // Don't keep the microphone open when leaving the screen or the app (battery).
  const release = useCallback(() => {
    if (session.current) ExpoSpeechRecognitionModule.stop();
  }, []);
  useFocusEffect(useCallback(() => release, [release]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') release();
    });
    return () => sub.remove();
  }, [release]);

  const key = withText ? activeKey : plain.activeKey;
  return { activeKey: key, isRecording: key !== null, start, stop };
}
