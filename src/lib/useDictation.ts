import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';

import { stopAll } from './audio';

export type DictationLang = 'pt' | 'en';
const LOCALE: Record<DictationLang, string> = { pt: 'pt-BR', en: 'en-US' };

const ERRORS: Record<string, string> = {
  'not-allowed': 'Permita o uso do microfone nas configurações do celular.',
  'language-not-supported': 'O reconhecimento de voz deste idioma não está disponível no celular.',
  'service-not-allowed': 'O reconhecimento de voz do Google não está disponível neste celular.',
  network: 'Sem internet e sem o pacote offline de reconhecimento de voz.',
};

/**
 * Speech-to-text with the phone's recognizer. `start(lang, onFinal)` listens once
 * (stops on silence) and calls `onFinal` with the recognized text. Stops when the
 * screen loses focus or the app goes to the background (battery).
 */
export function useDictation() {
  const [listening, setListening] = useState<DictationLang | null>(null);
  const [partial, setPartial] = useState('');
  const onFinalRef = useRef<((text: string) => void) | null>(null);
  const finalText = useRef('');
  // Recognition events are global (the phrase recorder uses them too): only react to our own session.
  const mine = useRef(false);

  useSpeechRecognitionEvent('start', () => {
    if (mine.current) setPartial('');
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!mine.current) return;
    const text = e.results[0]?.transcript ?? '';
    if (e.isFinal) finalText.current = `${finalText.current} ${text}`.trim();
    setPartial(e.isFinal ? finalText.current : `${finalText.current} ${text}`.trim());
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mine.current) return;
    if (e.error === 'aborted' || e.error === 'no-speech' || e.error === 'speech-timeout') return;
    const msg = ERRORS[e.error];
    if (msg) Alert.alert('Microfone', msg);
  });
  useSpeechRecognitionEvent('end', () => {
    if (!mine.current) return;
    mine.current = false;
    const text = finalText.current;
    const cb = onFinalRef.current;
    onFinalRef.current = null;
    finalText.current = '';
    setListening(null);
    setPartial('');
    if (cb && text) cb(text);
  });

  const start = useCallback(async (lang: DictationLang, onFinal: (text: string) => void) => {
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Microfone', ERRORS['not-allowed']);
      return;
    }
    await stopAll(); // don't let the app hear itself
    finalText.current = '';
    onFinalRef.current = onFinal;
    mine.current = true;
    setListening(lang);
    ExpoSpeechRecognitionModule.start({ lang: LOCALE[lang], interimResults: true, continuous: false });
  }, []);

  /** Stops listening and keeps what was recognized so far. */
  const stop = useCallback(() => ExpoSpeechRecognitionModule.stop(), []);

  /** Stops listening and discards the result. */
  const cancel = useCallback(() => {
    onFinalRef.current = null;
    // Only abort our own session; another screen may be recording.
    if (mine.current) ExpoSpeechRecognitionModule.abort();
  }, []);

  useFocusEffect(useCallback(() => cancel, [cancel]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') cancel();
    });
    return () => sub.remove();
  }, [cancel]);

  return { listening, partial, start, stop, cancel };
}
