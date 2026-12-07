import * as SQLite from 'expo-sqlite';

import { DEFAULT_CATEGORY, MAX_MASTERY, type NewPhrase, type Phrase } from './types';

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
      `);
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
  return db.getAllAsync<Phrase>('SELECT * FROM phrases ORDER BY createdAt DESC');
}

function clean(p: NewPhrase) {
  return {
    english: p.english.trim().replace(/\s+/g, ' '),
    portuguese: p.portuguese.trim(),
    phonetic: (p.phonetic ?? '').trim(),
    category: (p.category ?? '').trim() || DEFAULT_CATEGORY,
    masteryLevel: Math.max(0, Math.min(MAX_MASTERY, Math.round(Number(p.masteryLevel) || 0))),
  };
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
        'INSERT INTO phrases (id, english, phonetic, portuguese, category, audioUri, masteryLevel, createdAt) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)',
        newId(),
        p.english,
        p.phonetic,
        p.portuguese,
        p.category,
        p.masteryLevel,
        now - i,
      );
      added++;
    }
  });
  return { added, skipped };
}

export async function updatePhrase(id: string, p: NewPhrase): Promise<void> {
  const db = await getDb();
  const c = clean(p);
  await db.runAsync(
    'UPDATE phrases SET english = ?, phonetic = ?, portuguese = ?, category = ? WHERE id = ?',
    c.english,
    c.phonetic,
    c.portuguese,
    c.category,
    id,
  );
}

export async function deletePhrase(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM phrases WHERE id = ?', id);
}

export async function setPhraseAudio(id: string, audioUri: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE phrases SET audioUri = ? WHERE id = ?', audioUri, id);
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

export function computeStreaks(days: string[]): { current: number; best: number } {
  const set = new Set(days);
  const prev = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);

  // Current streak: counts back from today; if today has no practice yet, from yesterday.
  let cursor = new Date();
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
