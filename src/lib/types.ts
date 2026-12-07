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
  /** 0 (new) .. 5 (mastered). */
  masteryLevel: number;
  createdAt: number;
};

export type NewPhrase = {
  english: string;
  portuguese: string;
  phonetic?: string;
  category?: string;
  /** Only set when restoring a backup. */
  masteryLevel?: number;
};

export const MAX_MASTERY = 5;
/** A phrase counts as "learned" from this mastery level on. */
export const LEARNED_THRESHOLD = 3;
export const DEFAULT_CATEGORY = 'Geral';
