import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { configurePlaybackMode, configureRecordingMode, stopAll } from './audio';

type Phase = 'idle' | 'starting' | 'recording' | 'stopping';

/**
 * One microphone recorder for a whole screen. `start(key)` begins recording for
 * the item identified by `key`; `stop()` resolves with the temporary file URI.
 * Safe for hold-to-record: a stop requested while still starting is honoured.
 */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const phase = useRef<Phase>('idle');
  const startPromise = useRef<Promise<boolean> | null>(null);
  const startedAt = useRef(0);

  const start = useCallback(
    (key: string): Promise<boolean> => {
      if (phase.current !== 'idle') return Promise.resolve(false);
      phase.current = 'starting';
      const p = (async () => {
        try {
          const perm = await requestRecordingPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Microfone bloqueado', 'Permita o acesso ao microfone nas configurações do aparelho para gravar.');
            phase.current = 'idle';
            return false;
          }
          await stopAll();
          await configureRecordingMode();
          await recorder.prepareToRecordAsync();
          recorder.record();
          startedAt.current = Date.now();
          phase.current = 'recording';
          setActiveKey(key);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
          return true;
        } catch (e) {
          console.warn('recording failed to start', e);
          phase.current = 'idle';
          await configurePlaybackMode().catch(() => undefined);
          Alert.alert('Erro', 'Não foi possível iniciar a gravação.');
          return false;
        }
      })();
      startPromise.current = p;
      return p;
    },
    [recorder],
  );

  /** Stops recording. Resolves with the temp file URI, or null if nothing usable was recorded. */
  const stop = useCallback(async (): Promise<string | null> => {
    if (phase.current === 'starting' && startPromise.current) {
      const ok = await startPromise.current;
      if (!ok) return null;
    }
    if (phase.current !== 'recording') return null;
    phase.current = 'stopping';
    try {
      await recorder.stop();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      const tooShort = Date.now() - startedAt.current < 400;
      return tooShort ? null : recorder.uri;
    } catch (e) {
      console.warn('recording failed to stop', e);
      return null;
    } finally {
      phase.current = 'idle';
      setActiveKey(null);
      await configurePlaybackMode().catch(() => undefined);
    }
  }, [recorder]);

  return { activeKey, isRecording: activeKey !== null, start, stop };
}
