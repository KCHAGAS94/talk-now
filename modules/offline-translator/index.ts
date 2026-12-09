import { requireOptionalNativeModule } from 'expo';

export type Lang = 'pt' | 'en';

type NativeTranslator = {
  translate(text: string, from: Lang, to: Lang): Promise<string>;
  isModelDownloaded(tag: Lang): Promise<boolean>;
  downloadModel(tag: Lang): Promise<void>;
};

/** Null where the native module is missing (iOS, web, Expo Go). */
const native = requireOptionalNativeModule<NativeTranslator>('OfflineTranslator');

export const isTranslatorAvailable = native !== null;

function get(): NativeTranslator {
  if (!native) throw new Error('Tradução offline disponível só no app Android gerado pelo build-apk.');
  return native;
}

export function translate(text: string, from: Lang, to: Lang): Promise<string> {
  return get().translate(text, from, to);
}

/** True when both Portuguese and English models are already on the device. */
export async function modelsReady(): Promise<boolean> {
  const t = get();
  const [pt, en] = await Promise.all([t.isModelDownloaded('pt'), t.isModelDownloaded('en')]);
  return pt && en;
}

export async function downloadModels(): Promise<void> {
  const t = get();
  await t.downloadModel('pt');
  await t.downloadModel('en');
}
