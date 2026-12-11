// Offline English conversation partner ("Loop").
// Rule-based: it asks questions about everyday topics, reacts to the answers,
// remembers a few facts (name, city, job), answers simple questions about itself
// and points out common mistakes Brazilian learners make. No internet, no cost.
// It also talks with the user's own learned phrases (course days + "Minhas frases"):
// see vocabChat.ts.

import { matchVocab, nextVocabQuestion, type VocabItem } from './vocabChat';

export type ChatState = {
  /** Learned phrases Loop can use; set by the screen before each reply. */
  vocab?: VocabItem[];
  /** Learned phrases already used in this conversation (asked or quoted). */
  usedVocab: string[];
  /** Loop's own answer to the current learned-phrase question ("and you?"). */
  vocabMine?: string;
  turn: number;
  name?: string;
  place?: string;
  job?: string;
  /** Topic of the last question the bot asked. */
  topic: string;
  /** True when the last question was a follow-up inside the topic. */
  followUp: boolean;
  lastQuestion: string;
  asked: string[];
  ended: boolean;
};

export type BotReply = {
  text: string;
  /** Grammar tip (in Portuguese) about what the user said. */
  tip?: string;
  /** Speak this reply more slowly (the user asked to repeat). */
  slow?: boolean;
  /** Where the learned phrase used in the reply came from ("Dia 5", "Minhas frases"). */
  source?: string;
};

export const GREETING = "Hi! I'm Loop, your English practice partner. How are you today?";
export const GREETING_PT = 'Oi! Eu sou o Loop, seu parceiro de prática de inglês. Como você está hoje?';

export function newChatState(): ChatState {
  return { topic: 'how', followUp: false, lastQuestion: 'How are you today?', asked: ['how'], ended: false, usedVocab: [], turn: 0 };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];
const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const REFLECT: Record<string, string> = {
  i: 'you', me: 'you', my: 'your', mine: 'yours', myself: 'yourself', am: 'are',
  "i'm": "you're", "i've": "you've", "i'll": "you'll", "i'd": "you'd",
  you: 'I', your: 'my', yours: 'mine', "you're": "I'm",
};

/** "my dog and me" -> "your dog and you" */
function reflect(text: string): string {
  return text
    .split(' ')
    .map((w) => REFLECT[w] ?? w)
    .join(' ');
}

/** First few words of a capture, so echoes stay short. */
function short(text: string, words = 5): string {
  return text.split(' ').slice(0, words).join(' ');
}

const NEGATIVE = /\b(not (so |very |too )?(good|great|well|fine|ok|okay)|bad|sad|tired|sick|terrible|awful|horrible|stressed|bored|angry|upset|worried|exhausted|hate|boring|so so|more or less)\b/;
const POSITIVE = /\b(good|great|fine|well|happy|ok|okay|awesome|amazing|excellent|nice|cool|wonderful|fantastic|perfect|love|fun|excited|relaxed)\b/;
const YES = /^(yes|yeah|yep|yup|sure|of course|i do|i have|i did|i am|definitely|absolutely)\b/;
const NO = /^(no|nope|not really|i don't|i do not|i haven't|i have not|i didn't|never|not)\b/;

function sentiment(t: string): 'pos' | 'neg' | null {
  if (NEGATIVE.test(t)) return 'neg';
  if (POSITIVE.test(t)) return 'pos';
  return null;
}

const NOT_NAMES = new Set([
  'fine', 'good', 'great', 'ok', 'okay', 'well', 'tired', 'happy', 'sad', 'here', 'from', 'a', 'an', 'the',
  'not', 'so', 'very', 'just', 'sorry', 'yes', 'no', 'hi', 'hello', 'student', 'busy', 'bored', 'sick',
]);

// ---------------------------------------------------------------------------
// Facts the bot remembers
// ---------------------------------------------------------------------------

function learnFacts(t: string, s: ChatState) {
  const name =
    t.match(/\bmy name is (\w+)/)?.[1] ??
    t.match(/\bcall me (\w+)/)?.[1] ??
    (s.topic === 'name' ? (t.match(/^(?:i'm|i am|it's|it is) (\w+)$/)?.[1] ?? t.match(/^(\w+)$/)?.[1]) : undefined);
  if (name && !NOT_NAMES.has(name)) s.name = cap(name);

  const place = t.match(/\b(?:i'm|i am|i come) from ([a-z ]+?)(?: and | but |$)/)?.[1] ?? t.match(/\bi live in ([a-z ]+?)(?: and | but |$)/)?.[1];
  if (place && !/^(here|there|home)$/.test(place)) s.place = cap(short(place, 3));

  const job =
    t.match(/\bi work as an? ([a-z ]+?)(?: in | at | and |$)/)?.[1] ??
    t.match(/\bi(?:'m| am) an? ([a-z ]+?)(?: in | at | and |$)/)?.[1];
  if (job) s.job = short(job, 3);
}

// ---------------------------------------------------------------------------
// Common mistakes (tips in Portuguese)
// ---------------------------------------------------------------------------

const BASE_FORM: Record<string, string> = { went: 'go', did: 'do', saw: 'see', had: 'have', made: 'make', ate: 'eat', was: 'be', bought: 'buy', took: 'take' };

const TIPS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/\bi have (\d+) years\b/, (m) => `Para idade use "to be": "I am ${m[1]} years old".`],
  [/\b(i|we|they) (am|are) agree\b/, (m) => `"Agree" já é verbo: diga "${m[1] === 'i' ? 'I' : m[1]} agree" (sem "${m[2]}").`],
  [/\bpeople is\b/, () => '"People" é plural: diga "people are".'],
  [/\b(he|she|it) don't\b/, (m) => `Com ${m[1]} use "doesn't": "${m[1]} doesn't".`],
  [/\b(he|she|it) have\b/, (m) => `Com ${m[1]} use "has": "${m[1]} has".`],
  [/\b(didn't|did not) (went|did|saw|had|made|ate|was|bought|took)\b/, (m) => `Depois de "didn't" o verbo fica no infinitivo: "didn't ${BASE_FORM[m[2]]}".`],
  [/\bexplain me\b/, () => 'Diga "explain to me" (com "to").'],
  [/\bmake a question\b/, () => 'Em inglês se diz "ask a question".'],
  [/\bmore (better|easier|bigger|cheaper|faster)\b/, (m) => `"${m[1]}" já é comparativo: diga só "${m[1]}".`],
  [/\bi like very much\b/, () => 'Diga "I really like..." ou "I like it very much".'],
  [/\bin the weekend\b/, () => 'O mais comum é "on the weekend".'],
  [/\bdepends of\b/, () => 'Diga "it depends on".'],
  [/\bi am boring\b/, () => '"I am boring" = eu sou chato 😄. Para "estou entediado" diga "I am bored".'],
  [/\bwhat means\b/, () => 'Pergunte "What does ... mean?".'],
  [/\b(go|went|going) to home\b/, (m) => `Com "home" não usa "to": "${m[1]} home".`],
  [/\bi am with (hunger|hungry|thirst|thirsty|cold|sleep|sleepy)\b/, () => 'Diga "I am hungry / thirsty / cold / sleepy" (sem "with").'],
  [/\bi have (hunger|thirst|sleep)\b/, (m) => `Diga "I am ${m[1] === 'hunger' ? 'hungry' : m[1] === 'thirst' ? 'thirsty' : 'sleepy'}".`],
  [/\bthe (life|love|people|nature) is\b/, (m) => `Falando em geral, sem "the": "${m[1]} is...".`],
  [/\bi (?:stay|stayed) in home\b/, () => 'Diga "stay at home" (ou "stay home").'],
  [/\b(he|she) like\b(?! to)/, (m) => `Com ${m[1]} o verbo ganha "s": "${m[1]} likes".`],
  [/\bi'?m agree\b/, () => 'Diga apenas "I agree".'],
];

/** Grammar tip (in Portuguese) for a common mistake in what the user said, if any. */
export function grammarTip(input: string): string | undefined {
  return findTip(normalize(input));
}

function findTip(t: string): string | undefined {
  for (const [re, make] of TIPS) {
    const m = t.match(re);
    if (m) return make(m);
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Topics
// ---------------------------------------------------------------------------

type Reaction = { say: string; ask?: string };

type Topic = {
  id: string;
  ask: (s: ChatState) => string;
  /** The bot's own answer when the user asks "and you?". */
  mine: string;
  react?: (t: string, s: ChatState) => Reaction | undefined;
  /** Skip when the bot already knows the answer. */
  skip?: (s: ChatState) => boolean;
};

const TOPICS: Topic[] = [
  {
    id: 'how',
    ask: () => 'How are you today?',
    mine: "I'm great, thanks for asking! I'm always happy to practice English with you.",
    react: (t) => {
      if (/\btired|sleepy|exhausted\b/.test(t)) return { say: 'Oh, you feel tired? Remember to rest and drink some water!' };
      if (/\bsick|ill|headache\b/.test(t)) return { say: "Oh no, I'm sorry you're sick. I hope you feel better soon!" };
      const sen = sentiment(t);
      if (sen === 'neg') return { say: pick(["Oh, I'm sorry to hear that. I hope your day gets better!", "That's too bad. Let's talk a little, maybe it helps!"]) };
      if (sen === 'pos') return { say: pick(["That's great to hear!", 'Awesome! I love a good day.', 'Nice!']) };
      return undefined;
    },
  },
  {
    id: 'name',
    ask: () => "What's your name?",
    mine: "My name is Loop. I'm a little robot that lives in your phone!",
    skip: (s) => !!s.name,
    react: (_t, s) => (s.name ? { say: pick([`Nice to meet you, ${s.name}!`, `${s.name}? What a nice name!`]) } : undefined),
  },
  {
    id: 'from',
    ask: () => 'Where are you from?',
    mine: "I'm from the internet, but now I live in your phone! 😄",
    skip: (s) => !!s.place,
    react: (t, s) => {
      if (/\bbrazil\b/.test(t) || (s.place && /brazil|paulo|rio|minas|bahia|parana|goias|recife|fortaleza|curitiba|brasilia|salvador/i.test(s.place)))
        return { say: `${s.place ?? 'Brazil'}! I love Brazilian food and music.` };
      if (s.place) return { say: `${s.place}! I've heard it's a beautiful place.` };
      return undefined;
    },
  },
  {
    id: 'work',
    ask: () => 'What do you do? Do you work or study?',
    mine: "I work as an English teacher... well, a robot teacher! And I'm always studying new words.",
    skip: (s) => !!s.job,
    react: (t, s) => {
      if (/\b(student|study|studying|college|university|school)\b/.test(t))
        return { say: 'Oh, you study! That\'s great.', ask: 'What do you study?' };
      if (s.job) return { say: `A ${s.job}? That sounds interesting!`, ask: 'Do you like your job?' };
      if (/\bwork\b/.test(t)) return { say: 'Nice!', ask: 'What do you do at work?' };
      return undefined;
    },
  },
  {
    id: 'hobby',
    ask: () => 'What do you like to do in your free time?',
    mine: 'In my free time I like listening to music and learning new words.',
  },
  {
    id: 'food',
    ask: () => "What's your favorite food?",
    mine: "I love pizza! Well, I can't eat, but it looks delicious.",
    react: (t) => {
      const food = t.match(/\b(pizza|burger|hamburger|sushi|pasta|lasagna|rice|beans|feijoada|barbecue|churrasco|chocolate|ice cream|chicken|steak|meat|fish|salad|tacos|cake|bread|coxinha|acai|pastel)\b/)?.[1];
      if (food) return { say: pick([`${cap(food)}? Yum! Good choice.`, `Mmm, ${food}! I want some now.`]), ask: 'Can you cook?' };
      return undefined;
    },
  },
  {
    id: 'music',
    ask: () => 'What kind of music do you like?',
    mine: 'I like pop and rock. Music is a great way to learn English!',
    react: (t) => {
      const style = t.match(/\b(pop|rock|rap|hip hop|funk|sertanejo|samba|pagode|jazz|classical|gospel|country|electronic|reggae|mpb|forro|k ?pop)\b/)?.[1];
      if (style) return { say: `${cap(style)}! Good taste.`, ask: 'Who is your favorite singer or band?' };
      return undefined;
    },
  },
  {
    id: 'english',
    ask: () => 'Why are you learning English?',
    mine: "I want to help people speak English with confidence. That's my dream!",
    react: (t) => {
      if (/\b(job|work|career|money|company)\b/.test(t)) return { say: 'English can really help your career. Good decision!' };
      if (/\b(travel|trip)\b/.test(t)) return { say: 'Traveling is much better when you speak English!' };
      if (/\b(movie|movies|series|music|games?)\b/.test(t)) return { say: 'Great! Movies, music and games are full of English.' };
      return undefined;
    },
  },
  {
    id: 'weekend',
    ask: () => 'What did you do last weekend?',
    mine: 'Last weekend I stayed home and watched some movies.',
    react: (t) => {
      if (/\bnothing|stayed home|stay home|rested|slept\b/.test(t)) return { say: 'A quiet weekend is good sometimes. Rest is important!' };
      if (/\b(went|visited|travel|traveled|beach|party|park)\b/.test(t)) return { say: 'Sounds like a fun weekend!' };
      if (/\b(go|visit|watch|play)\b/.test(t) && !/\b(went|watched|played|visited)\b/.test(t))
        return { say: 'Sounds nice!' };
      return undefined;
    },
  },
  {
    id: 'movie',
    ask: () => 'Do you like movies or series? What is your favorite?',
    mine: 'My favorite movie is about robots, of course! 🤖',
  },
  {
    id: 'travel',
    ask: () => 'If you could travel anywhere, where would you go?',
    mine: "I'd go to London. I want to hear British English!",
    react: (t) => {
      const place = t.match(/\b(?:go to|visit|travel to|to) ([a-z ]+)$/)?.[1];
      if (place) return { say: `${cap(short(place, 3))}! I'd love to go there too.`, ask: 'Why do you want to go there?' };
      return undefined;
    },
  },
  {
    id: 'family',
    ask: () => 'Tell me about your family. Do you have brothers or sisters?',
    mine: "I don't have a family, but I have you! 😄",
    react: (t) => {
      if (YES.test(t) || /\b(brother|sister)s?\b/.test(t)) return { say: 'Nice!', ask: 'Do you get along with them?' };
      if (NO.test(t)) return { say: "Oh, you're an only child. Me too!" };
      return undefined;
    },
  },
  {
    id: 'sport',
    ask: () => 'Do you play any sports?',
    mine: "I can't play sports, but I like watching soccer.",
    react: (t) => {
      const sport = t.match(/\b(soccer|football|volleyball|basketball|tennis|swimming|running|gym|cycling|jiu jitsu|boxing|surf|skate)\b/)?.[1];
      if (sport) return { say: `${cap(sport)}! That's a great way to stay healthy.`, ask: 'How often do you practice?' };
      if (YES.test(t)) return { say: 'Cool!', ask: 'Which sport do you play?' };
      if (NO.test(t)) return { say: "That's okay! Walking is a good exercise too." };
      return undefined;
    },
  },
  {
    id: 'pet',
    ask: () => 'Do you have any pets?',
    mine: "I don't have pets, but I'd love to have a cat.",
    react: (t) => {
      if (/\b(dog|dogs|cat|cats|bird|fish|hamster|rabbit)\b/.test(t) || YES.test(t)) return { say: 'Aww, how cute!', ask: "What's its name?" };
      if (NO.test(t)) return { say: 'Oh, okay! Would you like to have one?' };
      return undefined;
    },
  },
  {
    id: 'routine',
    ask: () => 'What time do you usually wake up?',
    mine: "I never sleep, so I'm always awake! 😄",
    react: (t) => {
      const hour = Number(t.match(/\b(\d{1,2})\b/)?.[1]);
      if (hour && hour <= 6) return { say: "Wow, that's early! You're a morning person." };
      if (hour && hour >= 9) return { say: 'Nice, you like to sleep a little more!' };
      return undefined;
    },
  },
  {
    id: 'weather',
    ask: () => 'How is the weather today where you are?',
    mine: "It's always nice and warm inside your phone!",
    react: (t) => {
      if (/\b(hot|sunny|warm)\b/.test(t)) return { say: 'Hot and sunny! Remember to drink water.' };
      if (/\b(cold|chilly|freezing)\b/.test(t)) return { say: 'Brr! Stay warm.' };
      if (/\b(rain|raining|rainy|cloudy|storm)\b/.test(t)) return { say: 'A rainy day is perfect for studying English at home!' };
      return undefined;
    },
  },
  {
    id: 'today',
    ask: () => 'What are you going to do today?',
    mine: "Today I'm going to practice English with you!",
  },
  {
    id: 'dream',
    ask: () => 'What is your biggest dream?',
    mine: 'My dream is to help you speak English fluently!',
    react: () => ({ say: "That's a beautiful dream. I'm sure you can do it!" }),
  },
];

const TOPIC_BY_ID = Object.fromEntries(TOPICS.map((t) => [t.id, t]));

// ---------------------------------------------------------------------------
// Questions the user asks the bot
// ---------------------------------------------------------------------------

const ABOUT_ME: [RegExp, string][] = [
  [/\bwhat'?s your name|what is your name|who are you\b/, "My name is Loop. I'm your English practice partner!"],
  [/\bhow old are you\b/, "I'm very young. Only a few weeks old! 😄"],
  [/\bwhere (are you from|do you live)\b/, "I live inside your phone! It's cozy here."],
  [/\bare you (a )?(robot|human|real|person)\b/, "I'm a robot, but I'm a friendly one!"],
  [/\bhow are you\b/, "I'm great, thank you!"],
  [/\bwhat do you (like|do)\b/, 'I like talking with you and learning new words!'],
  [/\bdo you speak portuguese\b/, 'Só um pouquinho! But here we practice English. 😉'],
];

const ASK_BACK = /\b(and you|what about you|how about you|and yours|you too|what's yours|what is yours)\b/;
const QUESTION_START = /^(what|where|when|why|how|who|which|do you|does|are you|can you|is it|have you|would you)\b/;

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function nextTopic(s: ChatState): Topic | undefined {
  return TOPICS.find((t) => !s.asked.includes(t.id) && !t.skip?.(s));
}

function genericReaction(t: string): string {
  const liked = t.match(/\bi (?:really |also |just )?(?:like|love|enjoy|prefer) (.+)/)?.[1];
  // Keep only the main idea: "playing games with my friends" -> "playing games".
  const thing = liked && reflect(short(liked.split(/ (?:with|and|because|but|when|on|in|at|every|for|so|very|a lot)\b/)[0], 4));
  if (thing && !/^(it|that|this|them|him|her|you|so)$/.test(thing)) {
    return pick([`Oh, you like ${thing}? That's cool!`, `${thing.charAt(0).toUpperCase() + thing.slice(1)}? Nice choice!`, `I like ${thing} too!`]);
  }
  if (liked) return pick(['Cool!', 'Nice!', "That's great!"]);
  const sen = sentiment(t);
  if (sen === 'neg') return pick(["Oh, I'm sorry to hear that.", "That's too bad."]);
  if (YES.test(t)) return pick(['Cool!', 'Nice!', 'Great!']);
  if (NO.test(t)) return pick(['Oh, okay!', 'I see.', 'No problem!']);
  if (sen === 'pos') return pick(["That's great!", 'Awesome!', 'Nice!']);
  const words = t.split(' ').length;
  if (words <= 2) return pick(['I see!', 'Nice!', 'Oh, okay!']);
  return pick(["That's interesting!", 'Really? That\'s cool!', 'I see. Thanks for sharing!', 'Wow, nice!']);
}

/** Produces the bot's answer and updates the state in place. */
export function reply(input: string, s: ChatState): BotReply {
  const t = normalize(input);
  if (!t) return { text: "Sorry, I didn't hear you. Can you say that again?" };

  const tip = findTip(t);

  // Didn't understand / asked to repeat.
  if (/^(sorry|pardon|what|excuse me)$|\b(repeat|again|i don'?t understand|i didn'?t understand|slowly|slower|say that again)\b/.test(t))
    return { text: `No problem! ${s.lastQuestion}`, slow: true, tip };

  // Goodbye.
  if (/\b(bye|goodbye|see you|good night|i have to go|i gotta go|gotta go|talk to you later)\b/.test(t)) {
    s.ended = true;
    const name = s.name ? `, ${s.name}` : '';
    return { text: `Bye${name}! It was great talking to you. See you next time!`, tip };
  }

  if (s.ended) {
    s.ended = false;
    s.followUp = false;
    s.topic = 'how';
    s.lastQuestion = 'How are you?';
    return { text: "Hi again! Welcome back. How are you?", tip };
  }

  learnFacts(t, s);
  s.turn++;
  const parts: string[] = [];
  let question: string | undefined;
  let source: string | undefined;
  // Answering a learned-phrase question: that phrase is the expected match, not a repeat.
  const recent = s.topic === 'vocab' ? s.usedVocab.slice(0, -1) : s.usedVocab;
  const match = s.vocab?.length ? matchVocab(t, s.vocab, recent) : undefined;

  if (/^(thank you|thanks)\b/.test(t)) parts.push("You're welcome!");

  const topic = TOPIC_BY_ID[s.topic];
  const about = ABOUT_ME.find(([re]) => re.test(t));

  if (ASK_BACK.test(t)) {
    // Answer about the topic, then react to what they said before "and you?".
    const before = t.replace(ASK_BACK, '').trim();
    if (before && !s.followUp) {
      const r = topic?.react?.(before, s);
      if (r) parts.push(r.say);
    }
    parts.push(
      s.topic === 'vocab' && s.vocabMine ? `Me? ${s.vocabMine}! 😄` : (topic?.mine ?? "I'm doing great, thanks!"),
    );
  } else if (about) {
    parts.push(about[1]);
    // Keep the current question open so the user can still answer it.
    question = s.lastQuestion;
  } else if (QUESTION_START.test(t) && /\byou\b/.test(t)) {
    parts.push("Good question! I'm a simple robot, so I can only talk about a few things. 😅");
    question = s.lastQuestion;
  } else {
    const r = s.followUp ? undefined : topic?.react?.(t, s);
    if (!r && match) {
      // Talk back with the learned phrase closest to what the user said.
      source = match.category;
      const fresh = !s.usedVocab.includes(match.english);
      if (fresh) s.usedVocab.push(match.english);
      if (match.same) {
        parts.push(pick(["Perfect! That's a sentence from your lessons. 👏", 'Great! You used a sentence you learned! 👏']));
      } else if (!fresh) {
        // The user answered the question made from this phrase.
        parts.push(genericReaction(t));
      } else {
        parts.push(genericReaction(t));
        parts.push(
          match.mine
            ? pick([`Oh, ${lowerFirst(match.mine)} too!`, `That reminds me: ${lowerFirst(match.mine)}.`])
            : pick([`That reminds me of a sentence you learned: "${match.english}"`, `You know this one: "${match.english}"`]),
        );
        if (match.question) {
          question = match.question;
          s.topic = 'vocab';
          s.vocabMine = match.mine;
          s.followUp = true;
        }
      }
    } else {
      parts.push(r?.say ?? genericReaction(t));
    }
    if (r?.ask) {
      question = r.ask;
      s.followUp = true;
    }
  }

  if (!question) {
    s.followUp = false;
    // Every other question comes from the learned phrases (and all of them once the topics run out).
    const next = nextTopic(s);
    const vq = s.vocab && (s.turn % 2 === 1 || !next) ? nextVocabQuestion(s.vocab, s.usedVocab) : undefined;
    if (vq?.question) {
      s.usedVocab.push(vq.english);
      s.topic = 'vocab';
      s.vocabMine = vq.mine;
      source ??= vq.category;
      question = vq.question;
    } else if (next) {
      s.asked.push(next.id);
      s.topic = next.id;
      question = next.ask(s);
      if (next.id === 'name' || next.id === 'from') question = pick(['So, ', 'Tell me, ', '']) + question.charAt(0).toLowerCase() + question.slice(1);
      question = question.charAt(0).toUpperCase() + question.slice(1);
    } else {
      s.ended = true;
      const name = s.name ? `, ${s.name}` : '';
      parts.push(`We talked a lot today${name}! You did a great job. Tap "Nova conversa" to practice again.`);
    }
  }

  if (question) {
    s.lastQuestion = question;
    parts.push(question);
  }
  return { text: parts.join(' '), tip, source };
}

/** "I clean the house" stays with a capital I; other first words lose the capital. */
function lowerFirst(s: string): string {
  return /^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}
