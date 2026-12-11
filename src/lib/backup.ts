import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { Stage } from './course';
import { getAllNotes, localDay, type NoteRecord } from './db';
import type { NewPhrase, Phrase } from './types';

export const IMPORT_EXAMPLE = `[
  {
    "english": "I wake up early every day",
    "phonetic": "Ái uéik ăp ér-li év-ri déi",
    "portuguese": "Eu acordo cedo todos os dias",
    "category": "Minhas frases"
  },
  {
    "english": "See you tomorrow",
    "portuguese": "Até amanhã"
  }
]`;

type ParseResult = {
  items: NewPhrase[];
  invalid: number;
  practiceDays: string[];
  lessons: Stage[];
  xp: number;
  notes: NoteRecord[];
};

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
      note: pick(o, 'note', 'notes'),
      masteryLevel: typeof o.masteryLevel === 'number' ? o.masteryLevel : undefined,
      level: typeof o.level === 'number' ? o.level : undefined,
    });
  }
  const backup = Array.isArray(data)
    ? {}
    : (data as { practiceDays?: unknown; lessons?: unknown; xp?: unknown; notes?: unknown });
  const practiceDays = Array.isArray(backup.practiceDays)
    ? backup.practiceDays.filter((d): d is string => typeof d === 'string')
    : [];
  const lessons = Array.isArray(backup.lessons)
    ? backup.lessons.filter(
        (l): l is Stage => !!l && typeof l === 'object' && Number.isInteger(l.level) && Number.isInteger(l.day),
      )
    : [];
  const xp = typeof backup.xp === 'number' && backup.xp > 0 ? Math.round(backup.xp) : 0;
  const notes = Array.isArray(backup.notes)
    ? backup.notes.filter(
        (n): n is NoteRecord =>
          !!n && typeof n === 'object' && Number.isInteger(n.level) && Number.isInteger(n.day) && typeof n.text === 'string',
      )
    : [];
  return { items, invalid, practiceDays, lessons, xp, notes };
}

/** Writes a JSON backup of the texts and progress (recordings stay on the device) and opens the share sheet. */
export async function exportBackup(phrases: Phrase[], practiceDays: string[], lessons: Stage[], xp: number): Promise<void> {
  const payload = {
    app: 'MyEnglishLoop',
    version: 2,
    exportedAt: new Date().toISOString(),
    practiceDays,
    lessons: lessons.map(({ level, day }) => ({ level, day })),
    xp,
    notes: await getAllNotes(),
    phrases: phrases.map(({ english, phonetic, portuguese, category, note, masteryLevel, level, createdAt }) => ({
      english,
      phonetic,
      portuguese,
      category,
      ...(note ? { note } : {}),
      level,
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
