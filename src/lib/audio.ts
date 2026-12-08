import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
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

export async function configurePlaybackMode(): Promise<void> {
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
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
  if (!player) player = createAudioPlayer(null, { updateInterval: 100 });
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

let englishVoice: string | null = null;
let warnedNoEnglishVoice = false;

function voiceScore(v: Speech.Voice): number {
  const lang = v.language.replace('_', '-').toLowerCase();
  const id = v.identifier.toLowerCase();
  let score = 0;
  if (lang === 'en-us') score += 100;
  else if (lang.startsWith('en-')) score += 50;
  if (id.includes('local')) score += 20; // works offline
  if (id.includes('network')) score -= 40; // Android voices that need internet
  if (id.includes('notinstalled')) score -= 100;
  if (v.quality === Speech.VoiceQuality.Enhanced) score += 10;
  return score;
}

async function findEnglishVoice(): Promise<string | null> {
  if (englishVoice) return englishVoice;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const english = voices
      .filter((v) => v.language.toLowerCase().startsWith('en'))
      .sort((a, b) => voiceScore(b) - voiceScore(a));
    // Not cached when empty: Android may list no voices until its engine has started.
    englishVoice = english[0]?.identifier ?? null;
  } catch {
    englishVoice = null;
  }
  return englishVoice;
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

/** Speaks English text with the system TTS and resolves when done or stopped. */
export async function speak(text: string, rate = NORMAL_RATE): Promise<void> {
  await stopAll();
  const voice = await findEnglishVoice();
  if (!voice) warnNoEnglishVoice();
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
      language: 'en-US',
      ...(voice ? { voice } : {}),
      rate,
      onDone: finish,
      onStopped: finish,
      onError: finish,
    });
  });
}

// ---------- background keep-alive for the listening loop ----------
//
// Between phrases the loop is silent (TTS is not a media player), so iOS would
// suspend the app once the screen is locked. Playing a looped silent track keeps
// the audio session active, and its lock-screen entry shows the current phrase
// (on Android this is also the media notification that keeps the process alive).

let keepAlive: AudioPlayer | null = null;

function silentWav(): Uint8Array {
  const sampleRate = 8000;
  const n = sampleRate; // one second, 8-bit mono
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, 'data');
  v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128); // 128 = silence for unsigned 8-bit PCM
  return new Uint8Array(buf);
}

async function silentTrackUri(): Promise<string> {
  const file = new File(Paths.cache, 'silence.wav');
  if (!file.exists) {
    file.create({ intermediates: true });
    await file.write(silentWav());
  }
  return file.uri;
}

export async function startKeepAlive(title: string, subtitle: string): Promise<void> {
  try {
    await configurePlaybackMode();
    await requestNotificationPermissionsAsync().catch(() => undefined);
    if (!keepAlive) {
      keepAlive = createAudioPlayer({ uri: await silentTrackUri() });
      keepAlive.loop = true;
      keepAlive.volume = 0;
    }
    keepAlive.play();
    keepAlive.setActiveForLockScreen(true, { title, artist: subtitle, albumTitle: 'MyEnglishLoop' });
  } catch (e) {
    console.warn('keep-alive unavailable', e);
  }
}

export function updateKeepAlive(title: string, subtitle: string): void {
  try {
    keepAlive?.updateLockScreenMetadata({ title, artist: subtitle, albumTitle: 'MyEnglishLoop' });
  } catch {
    // Lock-screen metadata is cosmetic.
  }
}

export function stopKeepAlive(): void {
  if (!keepAlive) return;
  try {
    keepAlive.clearLockScreenControls();
    keepAlive.pause();
  } catch {
    // Ignore: the player may already be released.
  }
}
