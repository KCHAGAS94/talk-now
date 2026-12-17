import * as SQLite from 'expo-sqlite';

import { DEFAULT_CATEGORY, MASTERED_LEVEL, MAX_MASTERY, MIN_LEVEL, type NewPhrase, type Phrase } from './types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('myenglishloop.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS phrases (
          id TEXT PRIMARY KEY NOT NULL,
          english TEXT NOT NULL,
          phonetic TEXT NOT NULL DEFAULT '',
          portuguese TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT '${DEFAULT_CATEGORY}',
          audioUri TEXT,
          masteryLevel INTEGER NOT NULL DEFAULT 0,
          createdAt INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS practice_days (
          day TEXT PRIMARY KEY NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT
        );
        CREATE TABLE IF NOT EXISTS lessons (
          level INTEGER NOT NULL,
          day INTEGER NOT NULL,
          completedAt INTEGER NOT NULL,
          PRIMARY KEY (level, day)
        );
        CREATE TABLE IF NOT EXISTS notes (
          level INTEGER NOT NULL,
          day INTEGER NOT NULL,
          text TEXT NOT NULL,
          updatedAt INTEGER NOT NULL,
          PRIMARY KEY (level, day)
        );
      `);
      // v2: progressive levels. Installs from before this version lack the column.
      const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(phrases)');
      if (!cols.some((c) => c.name === 'level')) {
        await db.execAsync('ALTER TABLE phrases ADD COLUMN level INTEGER NOT NULL DEFAULT 1');
      }
      // v3: a note per phrase.
      if (!cols.some((c) => c.name === 'note')) {
        await db.execAsync("ALTER TABLE phrases ADD COLUMN note TEXT NOT NULL DEFAULT ''");
      }
      // v4: what the speech recognizer understood in the user's last recording.
      if (!cols.some((c) => c.name === 'heard')) {
        await db.execAsync("ALTER TABLE phrases ADD COLUMN heard TEXT NOT NULL DEFAULT ''");
      }
      return db;
    })();
  }
  return dbPromise;
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getAllPhrases(): Promise<Phrase[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Phrase>('SELECT * FROM phrases ORDER BY createdAt ASC');
  // Group by category in natural order ("Dia 2" before "Dia 10"), oldest first inside each.
  return rows.sort((a, b) => a.category.localeCompare(b.category, 'pt-BR', { numeric: true }) || a.createdAt - b.createdAt);
}

function clean(p: NewPhrase) {
  return {
    english: p.english.trim().replace(/\s+/g, ' '),
    portuguese: p.portuguese.trim(),
    phonetic: (p.phonetic ?? '').trim(),
    category: (p.category ?? '').trim() || DEFAULT_CATEGORY,
    note: (p.note ?? '').trim(),
    masteryLevel: Math.max(0, Math.min(MAX_MASTERY, Math.round(Number(p.masteryLevel) || 0))),
    level: clampLevel(p.level),
  };
}

function clampLevel(level: unknown): number {
  return Math.max(MIN_LEVEL, Math.min(MASTERED_LEVEL, Math.round(Number(level) || MIN_LEVEL)));
}

/** Inserts phrases in one transaction. Phrases whose English text already exists are skipped. */
export async function insertPhrases(items: NewPhrase[]): Promise<{ added: number; skipped: number }> {
  const db = await getDb();
  let added = 0;
  let skipped = 0;
  await db.withTransactionAsync(async () => {
    const now = Date.now();
    for (let i = 0; i < items.length; i++) {
      const p = clean(items[i]);
      if (!p.english || !p.portuguese) {
        skipped++;
        continue;
      }
      const dup = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM phrases WHERE lower(english) = lower(?)',
        p.english,
      );
      if (dup) {
        skipped++;
        continue;
      }
      // Later items get slightly later timestamps so a batch keeps its order.
      await db.runAsync(
        'INSERT INTO phrases (id, english, phonetic, portuguese, category, note, audioUri, masteryLevel, level, createdAt) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)',
        newId(),
        p.english,
        p.phonetic,
        p.portuguese,
        p.category,
        p.note,
        p.masteryLevel,
        p.level,
        // Later items get earlier timestamps; the list shows newest first, so
        // a batch keeps its file order when sorted oldest-first (loop, days).
        now - (items.length - i),
      );
      added++;
    }
  });
  return { added, skipped };
}

/**
 * Inserts the bundled course. Phrases the user already has (same English text)
 * are kept with their audio and progress, but moved into the course day when
 * they still sit in one of the old example categories.
 */
export async function seedVocabulary(items: NewPhrase[]): Promise<void> {
  const db = await getDb();
  await insertPhrases(items);
  await db.withTransactionAsync(async () => {
    for (const p of items) {
      await db.runAsync(
        "UPDATE phrases SET category = ?, phonetic = CASE WHEN phonetic = '' THEN ? ELSE phonetic END WHERE lower(english) = lower(?) AND category IN ('Bloco 1', 'Trabalho')",
        p.category ?? DEFAULT_CATEGORY,
        p.phonetic ?? '',
        p.english.trim(),
      );
    }
  });
}

/**
 * Course phonetics rewritten after install: each phrase still holding the old text gets the new one
 * (phonetics the user edited are left alone).
 */
export async function fixCoursePhonetics(fixes: { english: string; from: string; to: string }[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const f of fixes) {
      await db.runAsync('UPDATE phrases SET phonetic = ? WHERE lower(english) = lower(?) AND phonetic = ?', f.to, f.english, f.from);
    }
  });
}

/** Example groups from the first app version that are not part of the course. */
const LEGACY_CATEGORIES = ['Bloco 1', 'Trabalho'];

/** Moves phrases left in the old example groups to the default category, keeping audio and progress. */
export async function moveLegacyCategories(): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE phrases SET category = ? WHERE category IN (${LEGACY_CATEGORIES.map(() => '?').join(', ')})`,
    DEFAULT_CATEGORY,
    ...LEGACY_CATEGORIES,
  );
}

export async function updatePhrase(id: string, p: NewPhrase): Promise<void> {
  const db = await getDb();
  const c = clean(p);
  await db.runAsync(
    'UPDATE phrases SET english = ?, phonetic = ?, portuguese = ?, category = ?, note = COALESCE(?, note), level = COALESCE(?, level) WHERE id = ?',
    c.english,
    c.phonetic,
    c.portuguese,
    c.category,
    p.note === undefined ? null : c.note,
    p.level === undefined ? null : c.level,
    id,
  );
}

export async function setPhraseNote(id: string, note: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE phrases SET note = ? WHERE id = ?', note.trim(), id);
}

export async function deletePhrase(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM phrases WHERE id = ?', id);
}

/** Saves the recording; `heard` is what the recognizer understood ('' = unknown). */
export async function setPhraseAudio(id: string, audioUri: string | null, heard = ''): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE phrases SET audioUri = ?, heard = ? WHERE id = ?', audioUri, heard, id);
}

export async function changeMastery(id: string, delta: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE phrases SET masteryLevel = MAX(0, MIN(?, masteryLevel + ?)) WHERE id = ?',
    MAX_MASTERY,
    delta,
    id,
  );
}

// ---------- practice days / streak ----------

export function localDay(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function markPracticedToday(): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR IGNORE INTO practice_days (day) VALUES (?)', localDay());
}

export async function addPracticeDays(days: string[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const day of days) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) await db.runAsync('INSERT OR IGNORE INTO practice_days (day) VALUES (?)', day);
    }
  });
}

export async function getPracticeDays(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ day: string }>('SELECT day FROM practice_days ORDER BY day');
  return rows.map((r) => r.day);
}

/** `today` (YYYY-MM-DD) defaults to the current date; pass it to recompute when the date changes. */
export function computeStreaks(days: string[], today?: string): { current: number; best: number } {
  const set = new Set(days);
  const prev = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);

  // Current streak: counts back from today; if today has no practice yet, from yesterday.
  let cursor = new Date();
  if (today) {
    const [y, m, d] = today.split('-').map(Number);
    cursor = new Date(y, m - 1, d);
  }
  if (!set.has(localDay(cursor))) cursor = prev(cursor);
  let current = 0;
  while (set.has(localDay(cursor))) {
    current++;
    cursor = prev(cursor);
  }

  let best = 0;
  let run = 0;
  let last: Date | null = null;
  for (const day of [...set].sort()) {
    const [y, m, d] = day.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    run = last && localDay(prev(date)) === localDay(last) ? run + 1 : 1;
    best = Math.max(best, run);
    last = date;
  }
  return { current, best: Math.max(best, current) };
}

// ---------- course lessons / XP ----------

export type LessonRecord = { level: number; day: number };

export async function getCompletedLessons(): Promise<LessonRecord[]> {
  const db = await getDb();
  return db.getAllAsync<LessonRecord>('SELECT level, day FROM lessons ORDER BY level, day');
}

export async function completeLessons(items: LessonRecord[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const { level, day } of items) {
      await db.runAsync('INSERT OR IGNORE INTO lessons (level, day, completedAt) VALUES (?, ?, ?)', level, day, Date.now());
    }
  });
}

export async function getXp(): Promise<number> {
  return Number(await getMeta('xp')) || 0;
}

export async function addXp(amount: number): Promise<number> {
  const total = (await getXp()) + amount;
  await setMeta('xp', String(total));
  return total;
}

// ---------- notes (one per lesson day) ----------

export type NoteRecord = { level: number; day: number; text: string };

export async function getNote(level: number, day: number): Promise<string> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ text: string }>('SELECT text FROM notes WHERE level = ? AND day = ?', level, day);
  return row?.text ?? '';
}

/** Saves the note for a lesson day; an empty note is deleted. */
export async function saveNote(level: number, day: number, text: string): Promise<void> {
  const db = await getDb();
  if (!text.trim()) {
    await db.runAsync('DELETE FROM notes WHERE level = ? AND day = ?', level, day);
    return;
  }
  await db.runAsync(
    'INSERT OR REPLACE INTO notes (level, day, text, updatedAt) VALUES (?, ?, ?, ?)',
    level,
    day,
    text,
    Date.now(),
  );
}

export async function getAllNotes(): Promise<NoteRecord[]> {
  const db = await getDb();
  return db.getAllAsync<NoteRecord>('SELECT level, day, text FROM notes ORDER BY level, day');
}

/** Restores notes from a backup without overwriting notes already on the device. */
export async function importNotes(items: NoteRecord[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const { level, day, text } of items) {
      if (!text.trim()) continue;
      await db.runAsync(
        'INSERT OR IGNORE INTO notes (level, day, text, updatedAt) VALUES (?, ?, ?, ?)',
        level,
        day,
        text,
        Date.now(),
      );
    }
  });
}

// ---------- meta ----------

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string | null }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
}
