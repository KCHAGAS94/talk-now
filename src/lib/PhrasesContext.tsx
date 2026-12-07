import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { deleteAudio, saveRecording } from './audio';
import * as db from './db';
import { SAMPLE_PHRASES } from './samples';
import type { NewPhrase, Phrase } from './types';

type Ctx = {
  ready: boolean;
  phrases: Phrase[];
  categories: string[];
  practiceDays: string[];
  reload: () => Promise<void>;
  addPhrases: (items: NewPhrase[]) => Promise<{ added: number; skipped: number }>;
  updatePhrase: (id: string, p: NewPhrase) => Promise<void>;
  deletePhrase: (id: string) => Promise<void>;
  attachRecording: (id: string, tempUri: string) => Promise<void>;
  changeMastery: (id: string, delta: number) => Promise<void>;
  markPracticed: () => Promise<void>;
};

const PhrasesContext = createContext<Ctx | null>(null);

export function PhrasesProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [practiceDays, setPracticeDays] = useState<string[]>([]);

  const reload = useCallback(async () => {
    const [p, d] = await Promise.all([db.getAllPhrases(), db.getPracticeDays()]);
    setPhrases(p);
    setPracticeDays(d);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        // Seed a few example phrases on the very first launch only.
        if ((await db.getMeta('seeded')) !== '1') {
          const existing = await db.getAllPhrases();
          if (existing.length === 0) await db.insertPhrases(SAMPLE_PHRASES);
          await db.setMeta('seeded', '1');
        }
        await reload();
      } catch (e) {
        console.error('failed to open database', e);
      } finally {
        setReady(true);
      }
    })();
  }, [reload]);

  const addPhrases = useCallback(
    async (items: NewPhrase[]) => {
      const r = await db.insertPhrases(items);
      await reload();
      return r;
    },
    [reload],
  );

  const updatePhrase = useCallback(
    async (id: string, p: NewPhrase) => {
      await db.updatePhrase(id, p);
      await reload();
    },
    [reload],
  );

  const deletePhrase = useCallback(
    async (id: string) => {
      const old = phrases.find((p) => p.id === id);
      await db.deletePhrase(id);
      deleteAudio(old?.audioUri ?? null);
      await reload();
    },
    [phrases, reload],
  );

  const attachRecording = useCallback(
    async (id: string, tempUri: string) => {
      const old = phrases.find((p) => p.id === id);
      const rel = await saveRecording(tempUri, id);
      await db.setPhraseAudio(id, rel);
      if (old?.audioUri && old.audioUri !== rel) deleteAudio(old.audioUri);
      await reload();
    },
    [phrases, reload],
  );

  const changeMastery = useCallback(
    async (id: string, delta: number) => {
      await db.changeMastery(id, delta);
      await reload();
    },
    [reload],
  );

  const markPracticed = useCallback(async () => {
    await db.markPracticedToday();
    setPracticeDays(await db.getPracticeDays());
  }, []);

  const categories = useMemo(
    () => [...new Set(phrases.map((p) => p.category))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })),
    [phrases],
  );

  const value = useMemo<Ctx>(
    () => ({
      ready,
      phrases,
      categories,
      practiceDays,
      reload,
      addPhrases,
      updatePhrase,
      deletePhrase,
      attachRecording,
      changeMastery,
      markPracticed,
    }),
    [ready, phrases, categories, practiceDays, reload, addPhrases, updatePhrase, deletePhrase, attachRecording, changeMastery, markPracticed],
  );

  return <PhrasesContext.Provider value={value}>{children}</PhrasesContext.Provider>;
}

export function usePhrases(): Ctx {
  const ctx = useContext(PhrasesContext);
  if (!ctx) throw new Error('usePhrases must be used inside PhrasesProvider');
  return ctx;
}
