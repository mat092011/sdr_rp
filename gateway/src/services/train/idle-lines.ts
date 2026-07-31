import type { TtsPersonality } from '../ai/ai-api.service.js';
import { interpolate } from '../train-prompts.service.js';

// Phase E — the two utterances of the designed-silence UX: the prospect's check-in when the rep has gone
// quiet, and the sign-off it hangs up with. Both are spoken live through the call's pinned engine and
// persona voice, so latency does not matter here — only that the words are in the call language and in
// character.
//
// Why a static table rather than `train_prompts` rows: every prompt in this product is English prose that
// tells the model to answer in {{language}}; nothing in the prompt tables carries a language axis. The
// repo's existing *per-language prospect utterances* — the openers — are a static
// `Record<lang, Record<gender, …>>` map in frontend/src/features/train/openers.ts, and these lines are the
// same category of content. Resolving them here (rather than in the client) keeps the whole prospect
// identity — engine, voice, words — a server-side decision. The wire shape is just text in the
// call-start response, so moving these into admin-editable prompt rows later is a gateway-only change.
//
// LANGUAGE NOTES. Russian and Ukrainian inflect first-person past-tense verbs by speaker gender, and the
// prospect's gender is a per-call setting — so these lines deliberately avoid them ("Зв'язок пропав?",
// never "Я вас загубив/загубила"). German and English need no such care.

export type IdleLineKind = 'nudge' | 'signOff';
export type IdleLang = 'en' | 'de' | 'ru' | 'uk';
export type IdleDifficulty = 1 | 2 | 3;

// A personality with no table of its own resolves to `default`. The matrix is intentionally sparse:
// difficulty carries almost all of the tonal signal in a six-word check-in, and only `busy` and
// `friendly` read as genuinely different people at that length. Adding `skeptical`/`analytical`/
// `champion` rows later is a data edit — the resolver already looks for them.
type IdlePersonaKey = TtsPersonality | 'default';

type DifficultyLines = Record<IdleDifficulty, string>;
type PersonaLines = Partial<Record<IdlePersonaKey, DifficultyLines>> & { default: DifficultyLines };

const LANGS: readonly IdleLang[] = ['en', 'de', 'ru', 'uk'];

export const IDLE_LINES: Record<IdleLang, Record<IdleLineKind, PersonaLines>> = {
  en: {
    nudge: {
      default: {
        1: 'Hello? Are you still there?',
        2: 'Hello? Can you still hear me?',
        3: 'Hello? Is anyone there?',
      },
      busy: {
        1: "Sorry, are you still with me? I've got another call soon.",
        2: "Hello? I'm a bit short on time here.",
        3: "Hello? I can't wait around all day.",
      },
      friendly: {
        1: 'Hello? Still with me?',
        2: 'Hello? Did the line drop?',
        3: 'Hello? Are you still on the line?',
      },
    },
    signOff: {
      default: {
        1: "Looks like we got cut off. Let's pick this up another time — goodbye.",
        2: "I think we've lost the connection. I'll leave it here — goodbye.",
        3: "There's nothing coming through. I'm hanging up. Goodbye.",
      },
      busy: {
        1: "I have to get to my next meeting. Let's try again another time — goodbye.",
        2: "I can't stay on the line for this. Goodbye.",
        3: "I don't have time to wait. Goodbye.",
      },
      friendly: {
        1: 'Looks like we lost each other. Give me a call another time — bye for now.',
        2: "I'll let you go — call me back when it's a better moment. Bye.",
        3: "All right, I'm going to hang up. Bye.",
      },
    },
  },
  de: {
    nudge: {
      default: {
        1: 'Hallo? Sind Sie noch da?',
        2: 'Hallo? Hören Sie mich noch?',
        3: 'Hallo? Ist da noch jemand?',
      },
      busy: {
        1: 'Entschuldigung, sind Sie noch dran? Ich habe gleich einen Termin.',
        2: 'Hallo? Meine Zeit ist etwas knapp.',
        3: 'Hallo? Ich kann nicht den ganzen Tag warten.',
      },
      friendly: {
        1: 'Hallo? Noch da?',
        2: 'Hallo? Ist die Leitung weg?',
        3: 'Hallo? Sind Sie noch in der Leitung?',
      },
    },
    signOff: {
      default: {
        1: 'Anscheinend ist die Verbindung weg. Melden Sie sich ein andermal — auf Wiederhören.',
        2: 'Ich glaube, die Verbindung ist weg. Ich lasse es dabei — auf Wiederhören.',
        3: 'Hier kommt nichts mehr an. Ich lege auf. Auf Wiederhören.',
      },
      busy: {
        1: 'Ich muss zu meinem nächsten Termin. Versuchen wir es ein andermal — auf Wiederhören.',
        2: 'Dafür kann ich nicht in der Leitung bleiben. Auf Wiederhören.',
        3: 'Ich habe keine Zeit zu warten. Auf Wiederhören.',
      },
      friendly: {
        1: 'Wir haben uns wohl verloren. Rufen Sie mich gern noch einmal an — bis dann.',
        2: 'Ich lasse Sie weitermachen — melden Sie sich, wenn es besser passt. Tschüss.',
        3: 'Gut, ich lege jetzt auf. Tschüss.',
      },
    },
  },
  ru: {
    nudge: {
      default: {
        1: 'Алло? Вы ещё здесь?',
        2: 'Алло? Вы меня слышите?',
        3: 'Алло? Есть кто-нибудь?',
      },
      busy: {
        1: 'Извините, вы ещё на связи? У меня скоро встреча.',
        2: 'Алло? У меня мало времени.',
        3: 'Алло? Я не могу ждать весь день.',
      },
      friendly: {
        1: 'Алло? Вы ещё тут?',
        2: 'Алло? Связь пропала?',
        3: 'Алло? Вы ещё на линии?',
      },
    },
    signOff: {
      default: {
        1: 'Похоже, связь оборвалась. Свяжемся в другой раз — до свидания.',
        2: 'Кажется, связь пропала. На этом закончим — до свидания.',
        3: 'Тишина. Я кладу трубку. До свидания.',
      },
      busy: {
        1: 'Мне пора на следующую встречу. Давайте попробуем в другой раз — до свидания.',
        2: 'Я не могу столько ждать на линии. До свидания.',
        3: 'У меня нет времени ждать. До свидания.',
      },
      friendly: {
        1: 'Кажется, мы друг друга потеряли. Перезвоните как-нибудь — всего доброго.',
        2: 'Не буду вас задерживать — перезвоните, когда будет удобнее. До связи.',
        3: 'Хорошо, я кладу трубку. До свидания.',
      },
    },
  },
  uk: {
    nudge: {
      default: {
        1: 'Алло? Ви ще тут?',
        2: 'Алло? Ви мене чуєте?',
        3: 'Алло? Є хто-небудь?',
      },
      busy: {
        1: 'Перепрошую, ви ще на зв’язку? У мене скоро зустріч.',
        2: 'Алло? У мене мало часу.',
        3: 'Алло? Я не можу чекати цілий день.',
      },
      friendly: {
        1: 'Алло? Ви ще там?',
        2: 'Алло? Зв’язок пропав?',
        3: 'Алло? Ви ще на лінії?',
      },
    },
    signOff: {
      default: {
        1: 'Схоже, зв’язок обірвався. Зв’яжемося іншим разом — до побачення.',
        2: 'Здається, зв’язок зник. На цьому завершимо — до побачення.',
        3: 'Тиша. Я кладу слухавку. До побачення.',
      },
      busy: {
        1: 'Мені час на наступну зустріч. Спробуємо іншим разом — до побачення.',
        2: 'Я не можу стільки чекати на лінії. До побачення.',
        3: 'У мене немає часу чекати. До побачення.',
      },
      friendly: {
        1: 'Здається, ми загубили одне одного. Передзвоніть якось — усього доброго.',
        2: 'Не буду вас затримувати — передзвоніть, коли буде зручніше. До зв’язку.',
        3: 'Добре, я кладу слухавку. До побачення.',
      },
    },
  },
};

export interface IdleLineContext {
  language: string;
  personality?: string;
  difficulty?: number;
  // Persona fields available to {{placeholders}}. None of the shipped lines use one — the hook exists so
  // that tenant-authored lines ("This is {{name}} — still there?") stay a data change.
  persona?: { name?: string; title?: string; company?: string };
}

function normalizeLang(language: string | undefined): IdleLang {
  const lang = (language ?? 'en').slice(0, 2).toLowerCase();
  return LANGS.includes(lang as IdleLang) ? (lang as IdleLang) : 'en';
}

function normalizeDifficulty(difficulty: number | undefined): IdleDifficulty {
  return difficulty === 1 || difficulty === 3 ? difficulty : 2;
}

/**
 * The line this prospect says. Resolution: personality table when one exists → the `default` table;
 * unknown languages fall back to English, matching how `openerIdentity()` degrades.
 */
export function resolveIdleLine(kind: IdleLineKind, context: IdleLineContext): string {
  const lines = IDLE_LINES[normalizeLang(context.language)][kind];
  const personaLines = lines[context.personality as IdlePersonaKey] ?? lines.default;
  const template = personaLines[normalizeDifficulty(context.difficulty)];

  const persona = context.persona ?? {};
  return interpolate(template, {
    name: persona.name ?? '',
    title: persona.title ?? '',
    company: persona.company ?? '',
  });
}
