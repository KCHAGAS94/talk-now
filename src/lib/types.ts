export type Phrase = {
  id: string;
  english: string;
  phonetic: string;
  portuguese: string;
  category: string;
  /**
   * Path of the user's recording, relative to the app's document directory
   * (e.g. "audios/abc-123.m4a"). Stored relative because the absolute path of
   * the document directory can change between app updates on iOS.
   */
  audioUri: string | null;
  /** Exercise accuracy, 0..5. Used to pick weaker phrases more often in practice. */
  masteryLevel: number;
  /**
   * Legacy per-phrase level (v2). Levels now belong to the course path
   * (see course.ts); the column is kept so old databases and backups still load.
   */
  level: number;
  /** The user's own note about this phrase (separate from the lesson day's notes). */
  note: string;
  /** What the speech recognizer understood in the user's last recording ('' = nothing). */
  heard: string;
  createdAt: number;
};

export type NewPhrase = {
  english: string;
  portuguese: string;
  phonetic?: string;
  category?: string;
  note?: string;
  /** Only set when restoring a backup. */
  masteryLevel?: number;
  level?: number;
};

export const MAX_MASTERY = 5;
export const DEFAULT_CATEGORY = 'Minhas frases';

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 4;
/** Upper bound accepted for the legacy per-phrase level column. */
export const MASTERED_LEVEL = 5;

export const LEVELS: Record<number, { short: string; name: string; goal: string; exercise: string }> = {
  1: {
    short: 'N1',
    name: 'Associação total',
    goal: 'Leia, ouça e grave associando som, escrita e significado.',
    exercise: 'Completar a lacuna',
  },
  2: {
    short: 'N2',
    name: 'Desapego do português',
    goal: 'Pense direto em inglês. A tradução só aparece se você revelar.',
    exercise: 'Escolher o significado',
  },
  3: {
    short: 'N3',
    name: 'Leitura pura',
    goal: 'Só o inglês: lembre a pronúncia sozinho.',
    exercise: 'Falar a frase',
  },
  4: {
    short: 'N4',
    name: 'Ditado auditivo',
    goal: 'Sem texto: ouça e escreva a frase exata em inglês.',
    exercise: 'Ditado',
  },
};

/** What the screen shows for a phrase at a given course level (before "Revelar"). */
export function visibleParts(level: number) {
  return {
    english: level <= 3,
    phonetic: level <= 2,
    portuguese: level <= 1,
  };
}
