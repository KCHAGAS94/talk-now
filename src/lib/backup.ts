import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { localDay } from './db';
import type { NewPhrase, Phrase } from './types';

export const IMPORT_EXAMPLE = `[
  {
    "english": "I wake up early every day",
    "phonetic": "Ái uéik ăp ér-li év-ri déi",
    "portuguese": "Eu acordo cedo todos os dias",
    "category": "Bloco 1"
  },
  {
    "english": "See you tomorrow",
    "portuguese": "Até amanhã"
  }
]`;

type ParseResult = { items: NewPhrase[]; invalid: number; practiceDays: string[] };

const pick = (o: Record<string, unknown>, ...keys: string[]): string => {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return '';
};

/**
 * Accepts a JSON array of phrases, or a backup file ({ phrases: [...] }).
 * Also accepts the short keys "en" / "pt" / "ph" and "translation".
 * `defaultCategory` is used for items without a category.
 */
export function parseImport(text: string, defaultCategory: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text.trim());
  } catch (e) {
    throw new Error(`JSON inválido: ${(e as Error).message}`);
  }
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { phrases?: unknown }).phrases)
      ? (data as { phrases: unknown[] }).phrases
      : null;
  if (!list) throw new Error('O JSON precisa ser uma lista [ ... ] de frases ou um backup { "phrases": [ ... ] }.');

  const items: NewPhrase[] = [];
  let invalid = 0;
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') {
      invalid++;
      continue;
    }
    const o = raw as Record<string, unknown>;
    const english = pick(o, 'english', 'en');
    const portuguese = pick(o, 'portuguese', 'pt', 'translation');
    if (!english || !portuguese) {
      invalid++;
      continue;
    }
    items.push({
      english,
      portuguese,
      phonetic: pick(o, 'phonetic', 'ph', 'pronunciation'),
      category: pick(o, 'category', 'bloco', 'block') || defaultCategory,
      masteryLevel: typeof o.masteryLevel === 'number' ? o.masteryLevel : undefined,
    });
  }
  const days = !Array.isArray(data) && (data as { practiceDays?: unknown }).practiceDays;
  const practiceDays = Array.isArray(days) ? days.filter((d): d is string => typeof d === 'string') : [];
  return { items, invalid, practiceDays };
}

/** Writes a JSON backup of the texts (recordings stay on the device) and opens the share sheet. */
export async function exportBackup(phrases: Phrase[], practiceDays: string[]): Promise<void> {
  const payload = {
    app: 'MyEnglishLoop',
    version: 1,
    exportedAt: new Date().toISOString(),
    practiceDays,
    phrases: phrases.map(({ english, phonetic, portuguese, category, masteryLevel, createdAt }) => ({
      english,
      phonetic,
      portuguese,
      category,
      masteryLevel,
      createdAt,
    })),
  };
  const file = new File(Paths.cache, `myenglishloop-backup-${localDay()}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(payload, null, 2));

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Compartilhamento indisponível neste aparelho.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Exportar backup do MyEnglishLoop',
    UTI: 'public.json',
  });
}
