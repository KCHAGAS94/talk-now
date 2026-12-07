import type { NewPhrase } from './types';

/** Inserted once, on the first launch, so the app is not empty. Users can delete them. */
export const SAMPLE_PHRASES: NewPhrase[] = [
  {
    english: 'I wake up early every day',
    phonetic: 'Ái uéik ăp ér-li év-ri déi',
    portuguese: 'Eu acordo cedo todos os dias',
    category: 'Bloco 1',
  },
  {
    english: 'I drink coffee in the morning',
    phonetic: 'Ái drink kó-fi in dhă mór-ning',
    portuguese: 'Eu bebo café de manhã',
    category: 'Bloco 1',
  },
  {
    english: 'Could you say that again?',
    phonetic: 'Kud iú sêi dhét ă-guén?',
    portuguese: 'Você poderia repetir isso?',
    category: 'Bloco 1',
  },
  {
    english: 'I have a meeting at ten',
    phonetic: 'Ái rév ă mí-ting ét tén',
    portuguese: 'Eu tenho uma reunião às dez',
    category: 'Trabalho',
  },
  {
    english: 'Let me check my schedule',
    phonetic: 'Lét mi tchék mái ské-djul',
    portuguese: 'Deixa eu verificar minha agenda',
    category: 'Trabalho',
  },
];
