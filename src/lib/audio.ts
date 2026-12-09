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

// Audio plays only while the app is open: nothing runs in the background (battery).
export async function configurePlaybackMode(): Promise<void> {
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: false,
    allowsRecording: false,
    interruptionMode: 'doNotMix',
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
