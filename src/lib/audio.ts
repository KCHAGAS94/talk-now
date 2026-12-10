import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { Alert } from 'react-native';

// ---------- storage of user recordings ----------

const AUDIO_DIR = 'audios';

function audioDir(): Directory {
  const dir = new Directory(Paths.document, AUDIO_DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Turns a stored relative path ("audios/x.m4a") into a playable file URI, or null if the file is gone. */
export function resolveAudio(rel: string | null): string | null {
  if (!rel) return null;
  try {
    const file = new File(Paths.document, rel);
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

export function deleteAudio(rel: string | null): void {
  if (!rel) return;
  try {
    const file = new File(Paths.document, rel);
    if (file.exists) file.delete();
  } catch {
    // Nothing useful to do: the file is already unreachable.
  }
}

/**
 * Moves a fresh recording out of the recorder's temporary location into
 * documentDirectory/audios/ and returns its path relative to the document directory.
 */
export async function saveRecording(tempUri: string, phraseId: string): Promise<string> {
  const src = new File(tempUri);
  const ext = src.extension || '.m4a';
  const name = `${phraseId}-${Date.now()}${ext}`;
  await src.move(new File(audioDir(), name));
  return `${AUDIO_DIR}/${name}`;
}

// ---------- audio session ----------

// Background playback is allowed so the Loop can keep talking with the screen locked.
// Everything else is still stopped when the app leaves the screen (see _layout.tsx).
export async function configurePlaybackMode(): Promise<void> {
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    allowsRecording: false,
    interruptionMode: 'doNotMix',
  });
}

// ---------- background loop keep-alive ----------
//
// While the Loop plays, a silent clip loops on its own player with lock-screen
// controls. That starts Android's media foreground service (and keeps the iOS audio
// session alive), so the app is not frozen with the screen locked.
// React Native's setTimeout does NOT fire on Android while the screen is locked, so
// waits during the Loop are measured with this player's status events instead.

let keepAlive: AudioPlayer | null = null;
let keepAliveSub: { remove: () => void } | null = null;
let backgroundLoop = false;
const tickListeners = new Set<() => void>();

/** True while the Loop is playing: the app must not stop audio when it goes to the background. */
export function isBackgroundLoopActive(): boolean {
  return backgroundLoop;
}

/**
 * Starts the keep-alive. `onExternalPause` runs if the system or the lock-screen
 * controls pause it (pause button, phone call), so the Loop can pause too.
 */
export function startBackgroundLoop(title: string, onExternalPause: () => void): void {
  backgroundLoop = true;
  if (!keepAlive) {
    keepAlive = createAudioPlayer(require('../../assets/sounds/silence.wav'), { updateInterval: 250 });
    keepAlive.loop = true;
  }
  const p = keepAlive;
  keepAliveSub?.remove();
  let wasPlaying = false;
  const sub = p.addListener('playbackStatusUpdate', (s) => {
    tickListeners.forEach((fn) => fn());
    if (s.playing) wasPlaying = true;
    else if (wasPlaying && backgroundLoop && keepAliveSub === sub) {
      wasPlaying = false;
      onExternalPause();
    }
  });
  keepAliveSub = sub;
  p.play();
  try {
    p.setActiveForLockScreen(true, { title, artist: 'MyEnglishLoop' });
  } catch (e) {
    console.warn('lock screen', e);
  }
}

export function updateBackgroundLoopTitle(title: string): void {
  if (!backgroundLoop || !keepAlive) return;
  try {
    keepAlive.updateLockScreenMetadata({ title, artist: 'MyEnglishLoop' });
  } catch {
    // Lock-screen info is cosmetic.
  }
}

export function stopBackgroundLoop(): void {
  backgroundLoop = false;
  keepAliveSub?.remove();
  keepAliveSub = null;
  if (!keepAlive) return;
  keepAlive.pause();
  try {
    keepAlive.setActiveForLockScreen(false);
  } catch {
    // Already inactive.
  }
}

/**
 * Waits `ms`, calling `onTick` with the seconds left, until done or `alive()` is false.
 * Wakes on a timer (foreground) or on keep-alive status events (screen locked).
 */
export function waitMs(ms: number, alive: () => boolean, onTick?: (secondsLeft: number) => void): Promise<void> {
  const end = Date.now() + ms;
  return new Promise<void>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      const left = end - Date.now();
      if (!alive() || left <= 0) {
        tickListeners.delete(check);
        clearTimeout(timer);
        resolve();
        return;
      }
      onTick?.(Math.ceil(left / 1000));
      clearTimeout(timer);
      // 250 ms ticks: responsive enough to cancel, few wake-ups (battery).
      timer = setTimeout(check, Math.min(250, left));
    };
    tickListeners.add(check);
    check();
  });
}

export async function configureRecordingMode(): Promise<void> {
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
}

// ---------- playback (one shared player + TTS) ----------

let player: AudioPlayer | null = null;
let cancelCurrent: (() => void) | null = null;

function getPlayer(): AudioPlayer {
  // Status is only used to detect the end of a clip; a slower interval wakes the CPU less.
  if (!player) player = createAudioPlayer(null, { updateInterval: 500 });
  return player;
}

/** Stops whatever this module is currently playing or speaking. */
export async function stopAll(): Promise<void> {
  const cancel = cancelCurrent;
  cancelCurrent = null;
  cancel?.();
  player?.pause();
  await Speech.stop();
}

/** Plays a file and resolves when it ends, fails or is stopped. */
export async function playFile(uri: string): Promise<void> {
  await stopAll();
  const p = getPlayer();
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sub.remove();
      clearTimeout(timer);
      if (cancelCurrent === finish) cancelCurrent = null;
      resolve();
    };
    const sub = p.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish || s.error) finish();
    });
    // Safety net in case the "finished" event never arrives.
    const timer = setTimeout(finish, 60_000);
    cancelCurrent = finish;
    p.replace({ uri });
    p.play();
  });
}

export const NORMAL_RATE = 1.0;
export const SLOW_RATE = 0.75;

// ---------- choosing a real English voice ----------
//
// Passing only `language: 'en-US'` is not enough on many Android phones: when the
// engine has no English voice ready it silently falls back to the system voice
// (pt-BR), which reads "I" as "i" instead of "ai". So we pick an installed
// English voice explicitly and pass its identifier.

export type SpeechLang = 'en' | 'pt';

/** Preferred locale for each language. */
const LOCALE: Record<SpeechLang, string> = { en: 'en-US', pt: 'pt-BR' };

const voiceCache: Partial<Record<SpeechLang, string>> = {};
let warnedNoEnglishVoice = false;

function voiceScore(v: Speech.Voice, lang: SpeechLang): number {
  const locale = v.language.replace('_', '-').toLowerCase();
  const id = v.identifier.toLowerCase();
  let score = 0;
  if (locale === LOCALE[lang].toLowerCase()) score += 100;
  else if (locale.startsWith(`${lang}-`)) score += 50;
  if (id.includes('local')) score += 20; // works offline
  if (id.includes('network')) score -= 40; // Android voices that need internet
  if (id.includes('notinstalled')) score -= 100;
  if (v.quality === Speech.VoiceQuality.Enhanced) score += 10;
  return score;
}

async function findVoice(lang: SpeechLang): Promise<string | null> {
  const cached = voiceCache[lang];
  if (cached) return cached;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const best = voices
      .filter((v) => v.language.toLowerCase().startsWith(lang))
      .sort((a, b) => voiceScore(b, lang) - voiceScore(a, lang))[0];
    // Not cached when missing: Android may list no voices until its engine has started.
    if (best) voiceCache[lang] = best.identifier;
    return best?.identifier ?? null;
  } catch {
    return null;
  }
}

function warnNoEnglishVoice() {
  if (warnedNoEnglishVoice) return;
  warnedNoEnglishVoice = true;
  Alert.alert(
    'Voz em inglês não encontrada',
    'O celular não tem uma voz em inglês instalada, então a pronúncia pode sair com sotaque em português.\n\n' +
      'Para corrigir: Configurações → Sistema → Idioma → Saída de conversão de texto em voz → Mecanismo do Google → ' +
      'Instalar dados de voz → English (United States). Depois feche e abra o app.',
  );
}

/** Speaks text with the system TTS (English by default) and resolves when done or stopped. */
export async function speak(text: string, rate = NORMAL_RATE, lang: SpeechLang = 'en'): Promise<void> {
  await stopAll();
  const voice = await findVoice(lang);
  if (!voice && lang === 'en') warnNoEnglishVoice();
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (cancelCurrent === finish) cancelCurrent = null;
      resolve();
    };
    const timer = setTimeout(finish, 4000 + (text.length * 150) / rate);
    cancelCurrent = finish;
    Speech.speak(text, {
      language: LOCALE[lang],
      ...(voice ? { voice } : {}),
      rate,
      onDone: finish,
      onStopped: finish,
      onError: finish,
    });
  });
}
