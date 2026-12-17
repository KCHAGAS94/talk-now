// Lessons of the "Curso" tab (separate from the day-by-day path on the Vocabulário tab).

import { getMeta, setMeta } from './db';

/**
 * One item of a lesson: what is shown big (a letter, a number), its English word when it
 * isn't the same thing, and how it sounds (American English, written the Brazilian way).
 * `say` is what the English voice reads when the item is tapped.
 */
export type LessonItem = {
  label: string;
  english?: string;
  phonetic: string;
  say: string;
  /** Portuguese meaning shown under the phonetic (colors). */
  pt?: string;
  /** Color sample shown instead of the label (colors lesson). */
  swatch?: string;
  /** Ionicons name shown when the label is empty (default: calendar). */
  icon?: string;
};

/** `ordered`: the items have a natural order (A→Z, 1→10, Monday→Sunday), used by "Coloque na ordem". */
export type LessonSection = { title?: string; items: LessonItem[]; ordered?: boolean };

export type CourseLesson = {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  intro: string;
  /** grid = big tiles (letters); list = rows "label · English · phonetic" (numbers). */
  layout: 'grid' | 'list';
  sections: LessonSection[];
  playAllLabel: string;
};

const letter = (l: string, phonetic: string): LessonItem => ({ label: l, phonetic, say: l });
const num = (n: number, english: string, phonetic: string): LessonItem => ({ label: String(n), english, phonetic, say: english });

const ALPHABET: LessonItem[] = [
  letter('A', 'éi'),
  letter('B', 'bí'),
  letter('C', 'sí'),
  letter('D', 'dí'),
  letter('E', 'í'),
  letter('F', 'éf'),
  letter('G', 'djí'),
  letter('H', 'éitch'),
  letter('I', 'ái'),
  letter('J', 'djéi'),
  letter('K', 'kéi'),
  letter('L', 'él'),
  letter('M', 'ém'),
  letter('N', 'én'),
  letter('O', 'ôu'),
  letter('P', 'pí'),
  letter('Q', 'kiú'),
  letter('R', 'ár'),
  letter('S', 'és'),
  letter('T', 'tí'),
  letter('U', 'iú'),
  letter('V', 'ví'),
  letter('W', 'dâ-bou-iú'),
  letter('X', 'éks'),
  letter('Y', 'uái'),
  letter('Z', 'zí'),
];

// "r" between vowels (twenty, thirty…) sounds like the "r" of "caro", as Americans say it.
const NUMBERS: LessonSection[] = [
  {
    title: '1 a 10',
    ordered: true,
    items: [
      num(1, 'One', 'uân'),
      num(2, 'Two', 'tchú'),
      num(3, 'Three', 'thrí'),
      num(4, 'Four', 'fór'),
      num(5, 'Five', 'fáiv'),
      num(6, 'Six', 'síks'),
      num(7, 'Seven', 'sé-vên'),
      num(8, 'Eight', 'éit'),
      num(9, 'Nine', 'náin'),
      num(10, 'Ten', 'tén'),
    ],
  },
  {
    title: '11 a 20',
    ordered: true,
    items: [
      num(11, 'Eleven', 'i-lé-vên'),
      num(12, 'Twelve', 'tuélv'),
      num(13, 'Thirteen', 'thâr-tín'),
      num(14, 'Fourteen', 'fór-tín'),
      num(15, 'Fifteen', 'fíf-tín'),
      num(16, 'Sixteen', 'siks-tín'),
      num(17, 'Seventeen', 'sé-vên-tín'),
      num(18, 'Eighteen', 'ei-tín'),
      num(19, 'Nineteen', 'náin-tín'),
      num(20, 'Twenty', 'tuén-ti'),
    ],
  },
  {
    title: 'Dezenas: 10 a 100',
    ordered: true,
    items: [
      num(10, 'Ten', 'tén'),
      num(20, 'Twenty', 'tuén-ti'),
      num(30, 'Thirty', 'thâr-ri'),
      num(40, 'Forty', 'fór-ri'),
      num(50, 'Fifty', 'fíf-ti'),
      num(60, 'Sixty', 'síks-ti'),
      num(70, 'Seventy', 'sé-vên-ti'),
      num(80, 'Eighty', 'éi-ri'),
      num(90, 'Ninety', 'náin-ri'),
      num(100, 'One hundred', 'uân rân-drêd'),
    ],
  },
  {
    title: 'Centenas: 100 a 1000',
    ordered: true,
    items: [
      num(100, 'One hundred', 'uân rân-drêd'),
      num(200, 'Two hundred', 'tchú rân-drêd'),
      num(300, 'Three hundred', 'thrí rân-drêd'),
      num(400, 'Four hundred', 'fór rân-drêd'),
      num(500, 'Five hundred', 'fáiv rân-drêd'),
      num(600, 'Six hundred', 'síks rân-drêd'),
      num(700, 'Seven hundred', 'sé-vên rân-drêd'),
      num(800, 'Eight hundred', 'éit rân-drêd'),
      num(900, 'Nine hundred', 'náin rân-drêd'),
      num(1000, 'One thousand', 'uân tháu-zând'),
    ],
  },
];

const color = (english: string, phonetic: string, pt: string, swatch: string): LessonItem => ({
  label: pt,
  english,
  phonetic,
  say: english,
  pt,
  swatch,
});

const COLORS: LessonSection[] = [
  {
    title: 'Cores',
    items: [
      color('Red', 'réd', 'vermelho', '#E53935'),
      color('Blue', 'blú', 'azul', '#1E88E5'),
      color('Yellow', 'ié-lou', 'amarelo', '#FDD835'),
      color('Green', 'grín', 'verde', '#43A047'),
      color('Orange', 'ó-rindj', 'laranja', '#FB8C00'),
      color('Purple', 'pâr-pou', 'roxo', '#8E24AA'),
      color('Pink', 'pínk', 'rosa', '#EC407A'),
      color('Brown', 'bráun', 'marrom', '#6D4C41'),
      color('Black', 'blék', 'preto', '#000000'),
      color('White', 'uáit', 'branco', '#FFFFFF'),
      color('Gray', 'grêi', 'cinza', '#9E9E9E'),
      color('Beige', 'bêij', 'bege', '#D7C4A3'),
      color('Gold', 'gôuld', 'dourado', '#D4AF37'),
      color('Silver', 'síu-ver', 'prateado', '#C0C0C0'),
    ],
  },
  {
    title: 'Claro e escuro',
    items: [
      color('Light blue', 'láit blú', 'azul-claro', '#90CAF9'),
      color('Dark blue', 'dárk blú', 'azul-escuro', '#0D47A1'),
      color('Light green', 'láit grín', 'verde-claro', '#A5D6A7'),
      color('Dark green', 'dárk grín', 'verde-escuro', '#1B5E20'),
    ],
  },
];

/** Row with a short tag on the left ("Mon", "Jan", "2026"; '' = calendar icon), English, phonetic and meaning. */
const word = (label: string, english: string, phonetic: string, pt: string): LessonItem => ({ label, english, phonetic, say: english, pt });

const WEEKDAYS: LessonSection[] = [
  {
    title: 'Dias da semana',
    ordered: true,
    items: [
      word('Mon', 'Monday', 'mân-dêi', 'segunda-feira'),
      word('Tue', 'Tuesday', 'tchúz-dêi', 'terça-feira'),
      word('Wed', 'Wednesday', 'uénz-dêi', 'quarta-feira'),
      word('Thu', 'Thursday', 'thârz-dêi', 'quinta-feira'),
      word('Fri', 'Friday', 'frái-dêi', 'sexta-feira'),
      word('Sat', 'Saturday', 'sé-ter-dêi', 'sábado'),
      word('Sun', 'Sunday', 'sân-dêi', 'domingo'),
    ],
  },
  {
    title: 'Palavras do dia a dia',
    items: [
      word('', 'Day', 'dêi', 'dia'),
      word('', 'Week', 'uík', 'semana'),
      word('', 'Weekend', 'uík-end', 'fim de semana'),
      word('', 'Today', 'tchu-dêi', 'hoje'),
      word('', 'Yesterday', 'iés-ter-dêi', 'ontem'),
      word('', 'Tomorrow', 'tchu-mó-rou', 'amanhã'),
    ],
  },
];

const MONTHS: LessonSection[] = [
  {
    title: 'Meses',
    ordered: true,
    items: [
      word('Jan', 'January', 'djé-niu-é-ri', 'janeiro'),
      word('Feb', 'February', 'fé-bru-é-ri', 'fevereiro'),
      word('Mar', 'March', 'mártch', 'março'),
      word('Apr', 'April', 'êi-prou', 'abril'),
      word('May', 'May', 'mêi', 'maio'),
      word('Jun', 'June', 'djún', 'junho'),
      word('Jul', 'July', 'dju-lái', 'julho'),
      word('Aug', 'August', 'ó-gâst', 'agosto'),
      word('Sep', 'September', 'sep-tém-ber', 'setembro'),
      word('Oct', 'October', 'ók-tôu-ber', 'outubro'),
      word('Nov', 'November', 'nou-vém-ber', 'novembro'),
      word('Dec', 'December', 'di-sém-ber', 'dezembro'),
    ],
  },
  {
    title: 'Ano: como se fala',
    items: [
      word('', 'Month', 'mânth', 'mês'),
      word('', 'Year', 'íar', 'ano'),
      word('1990', 'Nineteen ninety', 'náin-tín náin-ri', 'mil novecentos e noventa'),
      word('2000', 'Two thousand', 'tchú tháu-zând', 'dois mil'),
      word('2010', 'Twenty ten', 'tuén-ti tén', 'dois mil e dez'),
      word('2025', 'Twenty twenty-five', 'tuén-ti tuén-ti fáiv', 'dois mil e vinte e cinco'),
      word('2026', 'Twenty twenty-six', 'tuén-ti tuén-ti síks', 'dois mil e vinte e seis'),
    ],
  },
];

/** Expression row with an icon on the left ("Good morning · (gud mór-ning) · bom dia"). */
const expr = (icon: string, english: string, phonetic: string, pt: string): LessonItem => ({ label: '', icon, english, phonetic, say: english, pt });

const GREETINGS: LessonSection[] = [
  {
    title: 'Chegando e cumprimentando',
    items: [
      expr('hand-left-outline', 'Hi', 'rái', 'oi'),
      expr('hand-left-outline', 'Hello', 'rê-lôu', 'olá'),
      expr('sunny-outline', 'Good morning', 'gud mór-ning', 'bom dia'),
      expr('partly-sunny-outline', 'Good afternoon', 'gud éf-ter-nún', 'boa tarde'),
      expr('cloudy-night-outline', 'Good evening', 'gud ív-ning', 'boa noite (ao chegar)'),
      expr('home-outline', 'Welcome', 'uél-kâm', 'bem-vindo(a)'),
      expr('home-outline', 'Welcome to Brazil', 'uél-kâm tchu bră-zíl', 'bem-vindo(a) ao Brasil'),
    ],
  },
  {
    title: 'Conhecendo alguém',
    items: [
      expr('chatbubble-ellipses-outline', 'Excuse me', 'iks-kiúz mi', 'com licença / desculpe'),
      expr('help-circle-outline', "What's your name?", 'uóts iór nêim', 'qual é o seu nome?'),
      expr('person-outline', "My name's Catalina", 'mái nêimz ká-ta-lí-na', 'meu nome é Catalina'),
      expr('people-outline', 'Nice to meet you', 'náis tchu mít iú', 'prazer em te conhecer'),
      expr('people-outline', 'Pleased to meet you', 'plízd tchu mít iú', 'muito prazer (mais formal)'),
      expr('people-outline', 'Nice to meet you too', 'náis tchu mít iú tchu', 'prazer, igualmente'),
    ],
  },
  {
    title: 'Despedindo-se',
    items: [
      expr('exit-outline', 'Goodbye', 'gud-bái', 'tchau / adeus'),
      expr('exit-outline', 'Bye', 'bái', 'tchau'),
      expr('time-outline', 'See you', 'sí iú', 'até logo'),
      expr('time-outline', 'See you tomorrow', 'sí iú tchu-mó-rou', 'até amanhã'),
      expr('moon-outline', 'Good night', 'gud náit', 'boa noite (ao sair ou dormir)'),
    ],
  },
];

export const COURSE_LESSONS: CourseLesson[] = [
  {
    id: 'alfabeto',
    number: 1,
    title: 'Alfabeto',
    subtitle: 'As 26 letras e como se fala o nome de cada uma',
    intro: 'Toque numa letra para ouvir. Embaixo de cada uma está como se fala o nome dela em inglês, escrito do jeito brasileiro.',
    layout: 'grid',
    sections: [{ items: ALPHABET, ordered: true }],
    playAllLabel: 'Ouvir o alfabeto inteiro',
  },
  {
    id: 'numeros',
    number: 2,
    title: 'Números',
    subtitle: 'De 1 a 20, as dezenas e as centenas até 1000',
    intro:
      'Toque num número para ouvir. Ao lado está o nome em inglês e como se fala, escrito do jeito brasileiro. ' +
      'Repare: "teen" (13 a 19) é forte e longo (tín); "ty" (20, 30…) é curto (ti / ri).',
    layout: 'list',
    sections: NUMBERS,
    playAllLabel: 'Ouvir todos os números',
  },
  {
    id: 'cores',
    number: 3,
    title: 'Cores',
    subtitle: 'As cores principais e como dizer claro e escuro',
    intro:
      'Toque numa cor para ouvir. Ao lado está o nome em inglês, como se fala e o significado. ' +
      'Repare: em inglês a cor vem antes da coisa: "a red car" (um carro vermelho).',
    layout: 'list',
    sections: COLORS,
    playAllLabel: 'Ouvir todas as cores',
  },
  {
    id: 'dias-da-semana',
    number: 4,
    title: 'Dias da semana',
    subtitle: 'De Monday a Sunday, e hoje, ontem e amanhã',
    intro:
      'Toque num dia para ouvir. Repare: em inglês os dias são escritos com letra maiúscula (Monday), ' +
      'e "na segunda" se diz "on Monday". A semana no calendário americano começa no domingo.',
    layout: 'list',
    sections: WEEKDAYS,
    playAllLabel: 'Ouvir todos os dias',
  },
  {
    id: 'meses-e-ano',
    number: 5,
    title: 'Meses e ano',
    subtitle: 'Os 12 meses e como se fala o ano',
    intro:
      'Toque num mês para ouvir. Os meses também são escritos com maiúscula (January), e "em janeiro" se diz "in January". ' +
      'O ano costuma ser lido em pares: 1990 = "nineteen ninety" (19 + 90); 2026 = "twenty twenty-six" (20 + 26).',
    layout: 'list',
    sections: MONTHS,
    playAllLabel: 'Ouvir todos os meses',
  },
  {
    id: 'ola-e-tchau',
    number: 6,
    title: 'Olá e tchau',
    subtitle: 'Cumprimentar, se apresentar e se despedir',
    intro:
      'Toque numa frase para ouvir. Repare: "Good evening" é para chegar à noite; "Good night" é só para ir embora ou dormir. ' +
      '"My name\'s" é a forma curta de "My name is". Para responder "Nice to meet you", diga "Nice to meet you too".',
    layout: 'list',
    sections: GREETINGS,
    playAllLabel: 'Ouvir todas as frases',
  },
];

export const findCourseLesson = (id: string | undefined) => COURSE_LESSONS.find((l) => l.id === id);

// ---------- notes (one per lesson, separate from the day notes) ----------

const noteKey = (id: string) => `courseNote:${id}`;

export async function getCourseNote(id: string): Promise<string> {
  return (await getMeta(noteKey(id))) ?? '';
}

export async function saveCourseNote(id: string, text: string): Promise<void> {
  await setMeta(noteKey(id), text.trim() ? text : '');
}

// ---------- challenge stars (best result per lesson, 0 = not passed yet) ----------

const starsKey = (id: string) => `courseStars:${id}`;

export async function getCourseStars(id: string): Promise<number> {
  return Number((await getMeta(starsKey(id))) ?? 0) || 0;
}

/** Keeps the best result; returns true when it beat the previous one. */
export async function saveCourseStars(id: string, stars: number): Promise<boolean> {
  if (stars <= (await getCourseStars(id))) return false;
  await setMeta(starsKey(id), String(stars));
  return true;
}

/** Lessons that have a note, in course order. */
export async function getAllCourseNotes(): Promise<{ lesson: CourseLesson; text: string }[]> {
  const out: { lesson: CourseLesson; text: string }[] = [];
  for (const lesson of COURSE_LESSONS) {
    const text = await getCourseNote(lesson.id);
    if (text.trim()) out.push({ lesson, text });
  }
  return out;
}
