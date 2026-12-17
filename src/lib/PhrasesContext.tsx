import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import initialVocabulary from '../data/initialVocabulary.json';
import { deleteAudio, saveRecording } from './audio';
import { computeProgress, type CourseProgress, type Stage } from './course';
import * as db from './db';
import type { NewPhrase, Phrase } from './types';

const SEED_KEY = 'seededInitialVocabularyV1';
const LEGACY_KEY = 'movedLegacyCategoriesV1';
const PHONETIC_FIX_KEY = 'coursePhoneticsFixV1';

// One spelling per word across the course ("day" = dêi, "home" = rôum, "have" = rév, "the" = dhă).
const PHONETIC_FIXES = [
  { english: 'I wake up early every day', from: 'Ái uéik ăp ér-li év-ri déi', to: 'Ái uéik ăp ér-li év-ri dêi' },
  { english: "I leave home at eight o'clock", from: 'Ái lív hôum ét êit ă-klók', to: 'Ái lív rôum ét êit ă-klók' },
  { english: 'Have a nice day', from: 'Rév ă náis déi', to: 'Rév ă náis dêi' },
  { english: "It's hot today", from: 'Its rót tchu-déi', to: 'Its rót tchu-dêi' },
  { english: 'The traffic is terrible today', from: 'Dhă tré-fik iz té-ri-bou tchu-déi', to: 'Dhă tré-fik iz té-ri-bou tchu-dêi' },
  { english: "I'm really tired today", from: 'Áim rí-li tái-erd tchu-déi', to: 'Áim rí-li tái-erd tchu-dêi' },
  { english: "The air conditioning isn't working", from: 'Dhi ér kon-dí-xâ-ning í-zent uâr-king', to: 'Dhă ér kon-dí-xâ-ning í-zent uâr-king' },
  { english: "I'll send you the report today", from: 'Áil sénd iú dhă ri-pórt tchu-déi', to: 'Áil sénd iú dhă ri-pórt tchu-dêi' },
  { english: 'If I had known, I would have called you', from: 'If ái réd nôun, ái uúd év kóld iú', to: 'If ái réd nôun, ái uúd rév kóld iú' },
];
const ADMIN_KEY = 'adminUnlockAll';

type Ctx = {
  ready: boolean;
  phrases: Phrase[];
  categories: string[];
  practiceDays: string[];
  lessons: Stage[];
  xp: number;
  progress: CourseProgress;
  reload: () => Promise<void>;
  addPhrases: (items: NewPhrase[]) => Promise<{ added: number; skipped: number }>;
  updatePhrase: (id: string, p: NewPhrase) => Promise<void>;
  /** Saves only the phrase's own note (separate from the lesson day's notes). */
  savePhraseNote: (id: string, note: string) => Promise<void>;
  deletePhrase: (id: string) => Promise<void>;
  /** Saves a new recording; `heard` is the recognized text, when available. */
  attachRecording: (id: string, tempUri: string, heard?: string | null) => Promise<void>;
  changeMastery: (id: string, delta: number) => Promise<void>;
  markPracticed: () => Promise<void>;
  /** Marks lessons as done (idempotent) and adds XP. */
  completeLessons: (stages: Stage[], xp?: number) => Promise<void>;
  addXp: (amount: number) => Promise<void>;
  /** Admin test mode: every course day is open (lessons done and XP are untouched). */
  adminUnlocked: boolean;
  setAdminUnlocked: (on: boolean) => Promise<void>;
};

const PhrasesContext = createContext<Ctx | null>(null);

export function PhrasesProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [practiceDays, setPracticeDays] = useState<string[]>([]);
  const [lessons, setLessons] = useState<Stage[]>([]);
  const [xp, setXp] = useState(0);
  const [adminUnlocked, setAdminUnlockedState] = useState(false);

  const reload = useCallback(async () => {
    const [p, d, l, x, admin] = await Promise.all([
      db.getAllPhrases(),
      db.getPracticeDays(),
      db.getCompletedLessons(),
      db.getXp(),
      db.getMeta(ADMIN_KEY),
    ]);
    setAdminUnlockedState(admin === '1');
    setPhrases(p);
    setPracticeDays(d);
    setLessons(l);
    setXp(x);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        // Load the 30-day course once (new installs and upgrades alike).
        if ((await db.getMeta(SEED_KEY)) !== '1') {
          await db.seedVocabulary(initialVocabulary as NewPhrase[]);
          await db.setMeta(SEED_KEY, '1');
        }
        // After seeding (which pulls course phrases out of the old groups), move the leftovers.
        if ((await db.getMeta(LEGACY_KEY)) !== '1') {
          await db.moveLegacyCategories();
          await db.setMeta(LEGACY_KEY, '1');
        }
        if ((await db.getMeta(PHONETIC_FIX_KEY)) !== '1') {
          await db.fixCoursePhonetics(PHONETIC_FIXES);
          await db.setMeta(PHONETIC_FIX_KEY, '1');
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

  // Autosaved while typing: patches the one phrase instead of reloading everything.
  const savePhraseNote = useCallback(async (id: string, note: string) => {
    await db.setPhraseNote(id, note);
    setPhrases((ps) => ps.map((p) => (p.id === id ? { ...p, note: note.trim() } : p)));
  }, []);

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
    async (id: string, tempUri: string, heard?: string | null) => {
      const old = phrases.find((p) => p.id === id);
      const rel = await saveRecording(tempUri, id);
      await db.setPhraseAudio(id, rel, heard ?? '');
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

  const completeLessons = useCallback(async (stages: Stage[], gained = 0) => {
    await db.completeLessons(stages);
    if (gained) setXp(await db.addXp(gained));
    setLessons(await db.getCompletedLessons());
  }, []);

  const addXp = useCallback(async (amount: number) => {
    setXp(await db.addXp(amount));
  }, []);

  const categories = useMemo(
    () => [...new Set(phrases.map((p) => p.category))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })),
    [phrases],
  );

  const setAdminUnlocked = useCallback(async (on: boolean) => {
    await db.setMeta(ADMIN_KEY, on ? '1' : '0');
    setAdminUnlockedState(on);
  }, []);

  const progress = useMemo(() => computeProgress(phrases, lessons, adminUnlocked), [phrases, lessons, adminUnlocked]);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      phrases,
      categories,
      practiceDays,
      lessons,
      xp,
      progress,
      reload,
      addPhrases,
      updatePhrase,
      savePhraseNote,
      deletePhrase,
      attachRecording,
      changeMastery,
      markPracticed,
      completeLessons,
      addXp,
      adminUnlocked,
      setAdminUnlocked,
    }),
    [
      adminUnlocked,
      setAdminUnlocked,
      ready,
      phrases,
      categories,
      practiceDays,
      lessons,
      xp,
      progress,
      reload,
      addPhrases,
      updatePhrase,
      savePhraseNote,
      deletePhrase,
      attachRecording,
      changeMastery,
      markPracticed,
      completeLessons,
      addXp,
    ],
  );

  return <PhrasesContext.Provider value={value}>{children}</PhrasesContext.Provider>;
}

export function usePhrases(): Ctx {
  const ctx = useContext(PhrasesContext);
  if (!ctx) throw new Error('usePhrases must be used inside PhrasesProvider');
  return ctx;
}
