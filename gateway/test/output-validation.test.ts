import { describe, expect, it } from 'bun:test';
import {
  validateEmail,
  validateSingle,
  validateSequence,
  violationsToRepairHint,
  NOVELTY_OVERLAP_THRESHOLD,
  firstNameOf,
  type ValidationContext,
} from '../src/services/output-validation.service.js';

const CTX: ValidationContext = {
  recipientFirstName: 'Jordan',
  senderName: 'Alex Rivera',
};

function codes(violations: { code: string }[]): string[] {
  return violations.map((v) => v.code);
}

const CLEAN_BODY = 'Jordan — saw the two new regions. Worth a look? Alex';

describe('validateEmail — identity', () => {
  it('passes clean copy', () => {
    expect(validateEmail({ body: CLEAN_BODY }, CTX)).toEqual([]);
  });

  it('flags a missing recipient name as hard', () => {
    const v = validateEmail({ body: 'Hi there — worth a look? Alex' }, CTX);
    expect(codes(v)).toContain('missing_recipient_name');
    expect(v.find((x) => x.code === 'missing_recipient_name')?.severity).toBe('hard');
  });

  it('flags a missing sender sign-off', () => {
    expect(codes(validateEmail({ body: 'Jordan — worth a look?' }, CTX))).toContain('missing_sender_signoff');
  });

  // Sign-offs legitimately shorten a full name; only the first token is required.
  it('accepts a first-name-only sign-off', () => {
    expect(codes(validateEmail({ body: 'Jordan — worth a look? Alex' }, CTX))).not.toContain(
      'missing_sender_signoff',
    );
  });

  it('matches names case-insensitively', () => {
    expect(codes(validateEmail({ body: 'JORDAN — worth a look? ALEX' }, CTX))).toEqual([]);
  });

  it('skips identity checks when no name was supplied', () => {
    expect(validateEmail({ body: 'Worth a look?' }, {})).toEqual([]);
  });

  it('reports an empty body and stops', () => {
    const v = validateEmail({ body: '   ' }, CTX);
    expect(codes(v)).toEqual(['empty_body']);
  });

  it('reports an empty subject when one was expected', () => {
    expect(codes(validateEmail({ subject: '', body: CLEAN_BODY }, CTX))).toContain('empty_subject');
  });
});

/**
 * The recipient name is the only hard identity rule, so every way of spelling a
 * name that is still the same name has to pass it. Each case below rejected
 * correct copy while the check compared raw lowercased strings.
 */
describe('validateEmail — recipient name spelling', () => {
  const nameCtx = (recipientFirstName: string): ValidationContext => ({ recipientFirstName });
  const missing = (name: string, body: string): boolean =>
    codes(validateEmail({ body }, nameCtx(name))).includes('missing_recipient_name');

  it('accepts a diacritic the model dropped or added', () => {
    expect(missing('Zoë', 'Hi Zoe — worth a look?')).toBe(false);
    expect(missing('Zoe', 'Hi Zoë — worth a look?')).toBe(false);
    expect(missing('Müller', 'Hi Muller — worth a look?')).toBe(false);
  });

  // Visually identical, different bytes: one stores é as a single codepoint, the
  // other as e plus a combining accent, and either can arrive from a CRM paste.
  it('accepts the same name composed and decomposed', () => {
    expect(missing('José'.normalize('NFC'), `Hi ${'José'.normalize('NFD')} — worth a look?`)).toBe(false);
    expect(missing('José'.normalize('NFD'), `Hi ${'José'.normalize('NFC')} — worth a look?`)).toBe(false);
  });

  it('accepts a typographic apostrophe and a dropped hyphen', () => {
    expect(missing("O'Brien", 'Hi O’Brien — worth a look?')).toBe(false);
    expect(missing('Anne-Marie', 'Hi Anne Marie — worth a look?')).toBe(false);
  });

  // The point of loosening the comparison is not to stop comparing.
  it('still rejects a body naming someone else', () => {
    expect(missing('Jordan', 'Hi Alex — worth a look?')).toBe(true);
    expect(missing('Zoë', 'Hi there — worth a look?')).toBe(true);
  });

  // Slavic greetings decline the name, so the nominative is not what appears.
  it('accepts a declined Cyrillic greeting', () => {
    expect(missing('Андрій', 'Вітаю, Андрію! Варто подивитись?')).toBe(false);
    expect(missing('Олена', 'Вітаю, Олено! Варто подивитись?')).toBe(false);
    expect(missing('Марія', 'Вітаю, Маріє! Варто подивитись?')).toBe(false);
    expect(missing('Андрей', 'Здравствуйте, Андрей! Стоит посмотреть?')).toBe(false);
  });

  it('still rejects a Cyrillic body naming someone else', () => {
    expect(missing('Олена', 'Вітаю, Дмитре! Варто подивитись?')).toBe(true);
  });

  // A stray Cyrillic word must not make an English body read as Cyrillic, or the
  // check quietly stops running for English.
  it('classifies a body by its dominant script', () => {
    expect(missing('Jordan', 'Hi Jordan — the Київстар deal. Worth a look?')).toBe(false);
    expect(missing('Jordan', 'Hi there — the Київстар deal. Worth a look?')).toBe(true);
  });
});

/**
 * The sign-off is soft, so none of this withholds copy — but a code that fires on
 * every Russian and Ukrainian email measures the language, not the defect.
 */
describe('validateEmail — sender sign-off', () => {
  const ctx = (senderName: string): ValidationContext => ({ senderName });
  const uk = (signoff: string): string => `Вітаю, Андрію!\n\nПобачив два нові регіони. Варто подивитись?\n\n${signoff}`;

  it('accepts a Cyrillic sender signing off in Cyrillic', () => {
    expect(codes(validateEmail({ body: uk('Олексій') }, ctx('Олексій Крисюк')))).toEqual([]);
    expect(codes(validateEmail({ body: uk('Олена') }, ctx('Олена Ковальчук')))).toEqual([]);
  });

  it('still reports a Cyrillic sign-off that names nobody', () => {
    expect(codes(validateEmail({ body: uk('Команда Neurobound') }, ctx('Олексій Крисюк')))).toContain(
      'missing_sender_signoff',
    );
  });

  it('accepts a sender name the model spelled without its diacritic', () => {
    expect(codes(validateEmail({ body: 'Hi Jordan — worth a look?\n\nJose' }, ctx('José Alvarez')))).toEqual([]);
    expect(codes(validateEmail({ body: 'Hi Jordan — worth a look?\n\nAnne Marie' }, ctx('Anne-Marie Roy')))).toEqual(
      [],
    );
  });

  // A Latin sender under a Cyrillic email is transliterated, not dropped.
  it('separates an unverifiable sign-off from a missing one', () => {
    const v = validateEmail({ body: uk('Олексій') }, ctx('Alex Rivera'));
    expect(codes(v)).toContain('sender_signoff_unverified');
    expect(codes(v)).not.toContain('missing_sender_signoff');
    expect(v.find((x) => x.code === 'sender_signoff_unverified')?.severity).toBe('soft');
  });
});

describe('validateEmail — recipient name across scripts', () => {
  const ctx: ValidationContext = { recipientFirstName: 'Andrii' };
  const body = 'Вітаю, Андрію! Варто подивитись?';

  // The prompt has the model transliterate and decline the name, so the Latin
  // spelling is legitimately absent. Unverifiable is not the same as wrong.
  it('records the name as unverified rather than missing', () => {
    const v = validateEmail({ body }, ctx);
    expect(codes(v)).toContain('recipient_name_unverified');
    expect(codes(v)).not.toContain('missing_recipient_name');
    expect(v.find((x) => x.code === 'recipient_name_unverified')?.severity).toBe('soft');
  });

  it('does not withhold the copy', () => {
    expect(validateSingle({ body }, ctx).valid).toBe(true);
  });

  // A soft code in the repair prompt would teach the model to write the Latin
  // name into a Cyrillic greeting — the tell this rule exists to prevent.
  it('stays out of the repair hint', () => {
    expect(violationsToRepairHint(validateEmail({ body }, ctx))).not.toContain('recipient_name_unverified');
  });
});

describe('validateEmail — template leakage', () => {
  it.each([
    ['braces', 'Jordan {{company}} worth a look? Alex', 'placeholder_braces'],
    ['brackets', 'Jordan [Company Name] worth a look? Alex', 'placeholder_brackets'],
    ['angle', 'Jordan <first_name> worth a look? Alex', 'placeholder_angle'],
  ])('flags unrendered %s', (_label, body, code) => {
    expect(codes(validateEmail({ body }, CTX))).toContain(code);
  });

  // Ordinary prose in brackets should not trip the bracket rule.
  it('does not flag a lowercase parenthetical aside', () => {
    expect(codes(validateEmail({ body: 'Jordan [see below] worth a look? Alex' }, CTX))).not.toContain(
      'placeholder_brackets',
    );
  });
});

describe('validateEmail — stock patterns', () => {
  // Every one of these appeared in live output despite the prompt forbidding it.
  it.each([
    ['Any thoughts?', 'stock_any_thoughts'],
    ['Closing the loop here.', 'stock_closing_the_loop'],
    ['Just a last note.', 'stock_last_note'],
    ['Just checking in.', 'stock_checking_in'],
    ['Bumping this up.', 'stock_bumping'],
    ['Thumbs up or thumbs down?', 'stock_thumbs'],
    ['Ill check back in 30 days.', 'stock_check_back_days'],
    ['I tried calling yesterday.', 'stock_other_channel'],
    ['I reached out on LinkedIn too.', 'stock_other_channel'],
  ])('flags %s', (phrase, code) => {
    expect(codes(validateEmail({ body: `Jordan — ${phrase} Alex` }, CTX))).toContain(code);
  });

  it('checks the subject as well as the body', () => {
    expect(codes(validateEmail({ subject: 'closing the loop', body: CLEAN_BODY }, CTX))).toContain(
      'stock_closing_the_loop',
    );
  });

  // Severity, not detection, is what decides whether the seller loses the
  // generation. These all have a legitimate variant, so they are measured only.
  it.each([
    'stock_any_thoughts',
    'stock_closing_the_loop',
    'stock_last_note',
    'stock_checking_in',
    'stock_bumping',
    'stock_thumbs',
    'stock_check_back_days',
  ])('records %s as soft', (code) => {
    const bodies: Record<string, string> = {
      stock_any_thoughts: 'Any thoughts?',
      stock_closing_the_loop: 'Closing the loop here.',
      stock_last_note: 'Just a last note.',
      stock_checking_in: 'Just checking in.',
      stock_bumping: 'Bumping this up.',
      stock_thumbs: 'Thumbs up or thumbs down?',
      stock_check_back_days: 'Ill check back in 30 days.',
    };
    const v = validateEmail({ body: `Jordan — ${bodies[code]} Alex` }, CTX);
    expect(v.find((x) => x.code === code)?.severity).toBe('soft');
  });

  // No legitimate variant: the product has no voice or LinkedIn channel, so
  // every one of these is a fabricated prior contact.
  it('keeps a claimed outreach on another channel hard', () => {
    const v = validateEmail({ body: 'Jordan — I left you a voicemail yesterday. Alex' }, CTX);
    expect(v.find((x) => x.code === 'stock_other_channel')?.severity).toBe('hard');
  });
});

describe('validateEmail — copy that used to be rejected', () => {
  // Each of these was measured rejecting on 2026-08-03 against a validator that
  // held every style rule hard. A rejection costs the whole generation.
  it.each([
    ['a breakup touch', 'Jordan,\n\nClosing the loop on this one. If ramp is not on your plate, I will leave it alone.\n\nAlex'],
    ['a team sign-off', 'Hi Jordan,\n\nSaw the hiring push. Worth a look?\n\nThe Neurobound team'],
    ['a bracketed funding round', 'Hi Jordan,\n\nYour [Series B] announcement caught my eye. Relevant at all?\n\nAlex'],
    ['a bracketed company name', 'Hi Jordan,\n\nWe looked at how [Acme Corp] handles ramp. Relevant?\n\nAlex'],
    ['ordinary follow-up phrasing', 'Hi Jordan,\n\nFollowing up on the ramp question. Should I leave this alone?\n\nAlex'],
    ['no sign-off at all', 'Hi Jordan,\n\nSaw the hiring push. Worth a look?'],
  ])('ships %s', (_label, body) => {
    expect(validateSingle({ body }, CTX).valid).toBe(true);
  });

  it('still rejects a real merge field', () => {
    expect(validateSingle({ body: 'Hi {{firstName}},\n\nSaw the push.\n\nAlex' }, CTX).valid).toBe(false);
    expect(validateSingle({ body: 'Hi Jordan,\n\nSaw the push at [Company Name].\n\nAlex' }, CTX).valid).toBe(false);
    expect(validateSingle({ body: 'Hi Jordan,\n\nSaw the push at [FIRST_NAME].\n\nAlex' }, CTX).valid).toBe(false);
  });
});

describe('validateEmail — proof and numbers', () => {
  it('flags a dropped proof metric as soft', () => {
    const v = validateEmail({ body: CLEAN_BODY }, { ...CTX, proofMetric: { value: 18, unit: 'days' } });
    const found = v.find((x) => x.code === 'proof_metric_altered');
    expect(found?.severity).toBe('soft');
  });

  it('passes when the metric is present', () => {
    const v = validateEmail(
      { body: 'Jordan — cut ramp by 18 days. Worth a look? Alex' },
      { ...CTX, proofMetric: { value: 18, unit: 'days' } },
    );
    expect(codes(v)).not.toContain('proof_metric_altered');
  });

  it('flags a number absent from the supplied context', () => {
    const v = validateEmail(
      { body: 'Jordan — teams see 40% faster ramp. Worth a look? Alex' },
      { ...CTX, contextText: 'Hiring 20 AEs across two regions' },
    );
    expect(codes(v)).toContain('unsupported_number');
  });

  it('allows a number that came from the context', () => {
    const v = validateEmail(
      { body: 'Jordan — 20 new AEs is a lot to ramp. Worth a look? Alex' },
      { ...CTX, contextText: 'Hiring 20 AEs across two regions' },
    );
    expect(codes(v)).not.toContain('unsupported_number');
  });

  // Years read as context rather than as a performance claim.
  it('ignores four-digit years', () => {
    const v = validateEmail({ body: 'Jordan — since 2024. Worth a look? Alex' }, { ...CTX, contextText: 'no digits' });
    expect(codes(v)).not.toContain('unsupported_number');
  });

  it('flags an over-long body as soft only', () => {
    const v = validateEmail({ body: `Jordan ${'x'.repeat(2000)} Alex` }, CTX);
    expect(v.find((x) => x.code === 'body_too_long')?.severity).toBe('soft');
  });
});

describe('validateSequence', () => {
  function email(position: number, body: string, subject = `subject ${position}`) {
    return { position, subject, body };
  }

  it('accepts a varied sequence', () => {
    const result = validateSequence(
      [
        email(1, 'Jordan — two new regions means more ramping at once. Worth a look? Alex'),
        email(2, 'Jordan — managers absorb that coaching load personally. Relevant? Alex'),
        email(3, 'Jordan — one team cut onboarding drag with structured practice. Alex'),
      ],
      CTX,
    );
    expect(result.valid).toBe(true);
    expect(codes(result.violations)).not.toContain('touch_not_novel');
  });

  it('flags a restated touch as not novel', () => {
    const repeated = 'Jordan — two new regions means more ramping at once right now. Worth a look? Alex';
    const result = validateSequence([email(1, repeated), email(2, repeated)], CTX);
    expect(codes(result.violations)).toContain('touch_not_novel');
  });

  it('keeps novelty violations soft so copy is not rejected for them', () => {
    const repeated = 'Jordan — two new regions means more ramping at once right now. Worth a look? Alex';
    const result = validateSequence([email(1, repeated), email(2, repeated)], CTX);
    expect(result.valid).toBe(true);
    expect(result.violations.find((v) => v.code === 'touch_not_novel')?.severity).toBe('soft');
  });

  it('flags a duplicate subject, ignoring the Re: prefix', () => {
    const result = validateSequence(
      [
        email(1, 'Jordan — first angle here entirely. Alex', 'q3 ramp'),
        email(2, 'Jordan — a different second angle. Alex', 'Re: q3 ramp'),
      ],
      CTX,
    );
    expect(codes(result.violations)).toContain('duplicate_subject');
  });

  it('flags an unexpected email count as hard', () => {
    const result = validateSequence([email(1, CLEAN_BODY)], CTX, 5);
    expect(result.valid).toBe(false);
    expect(codes(result.violations)).toContain('unexpected_email_count');
  });

  it('reports the offending position for a per-email violation', () => {
    const result = validateSequence([email(1, CLEAN_BODY), email(2, 'No name here at all.')], CTX);
    const found = result.violations.find((v) => v.code === 'missing_recipient_name');
    expect(found?.position).toBe(2);
  });

  it('exposes a sane novelty threshold', () => {
    expect(NOVELTY_OVERLAP_THRESHOLD).toBeGreaterThan(0);
    expect(NOVELTY_OVERLAP_THRESHOLD).toBeLessThan(1);
  });
});

/**
 * Novelty is the only check on whether a sequence says the same thing five times,
 * and it tokenized ASCII only — so it scored two identical Ukrainian touches as
 * having nothing in common, and shredded every German word carrying an umlaut
 * into fragments that any two German emails share.
 */
describe('validateSequence — novelty outside ASCII', () => {
  const uk: ValidationContext = { recipientFirstName: 'Андрій', senderName: 'Олексій' };
  const de: ValidationContext = { recipientFirstName: 'Jörg', senderName: 'Anke' };
  const email = (position: number, body: string, subject = `subject ${position}`) => ({ position, subject, body });
  const notNovel = (violations: { code: string }[]): boolean => codes(violations).includes('touch_not_novel');

  const UK_REGIONS =
    'Вітаю, Андрію! Побачив, що ви відкрили два нові регіони. У командах у схожій ситуації цикл узгодження скорочувався вдвічі. Варто подивитись? Олексій';
  const UK_REGIONS_RESTATED =
    'Вітаю, Андрію! Побачив, що ви відкрили два нові регіони. У командах у схожій ситуації цикл узгодження скорочувався вдвічі. Цікаво подивитись? Олексій';
  const UK_COACHING =
    'Вітаю, Андрію! Менеджери зараз самі тягнуть навчання нових людей. Один клієнт зняв це структурованою практикою. Актуально? Олексій';

  it('flags a restated Cyrillic touch', () => {
    const result = validateSequence([email(1, UK_REGIONS), email(2, UK_REGIONS_RESTATED)], uk);
    expect(notNovel(result.violations)).toBe(true);
    expect(result.violations.find((v) => v.code === 'touch_not_novel')?.severity).toBe('soft');
  });

  // The point of counting Cyrillic words is not to flag every Cyrillic sequence.
  it('leaves Cyrillic touches making different points alone', () => {
    expect(notNovel(validateSequence([email(1, UK_REGIONS), email(2, UK_COACHING)], uk).violations)).toBe(false);
  });

  it('reads German words with umlauts as whole words', () => {
    const märkte = 'Hallo Jörg — für Ihre Führungskräfte heißt das längere Abstimmung über größere Märkte. Blick wert? Anke';
    const restated =
      'Hallo Jörg — für Ihre Führungskräfte heißt das längere Abstimmung über größere Märkte. Einen Blick wert? Anke';
    const onboarding =
      'Hallo Jörg — Ihre Manager übernehmen das Onboarding zurzeit selbst. Ein Kunde löste das mit strukturierter Übung. Relevant? Anke';
    expect(notNovel(validateSequence([email(1, märkte), email(2, restated)], de).violations)).toBe(true);
    expect(notNovel(validateSequence([email(1, märkte), email(2, onboarding)], de).violations)).toBe(false);
  });
});

describe('validateSingle / repair hint', () => {
  it('marks copy invalid only on hard violations', () => {
    expect(validateSingle({ body: 'No name. Any thoughts?' }, CTX).valid).toBe(false);
    expect(validateSingle({ body: `Jordan ${'x'.repeat(2000)} Alex` }, CTX).valid).toBe(true);
  });

  it('summarises only hard violations for the repair prompt', () => {
    const { violations } = validateSingle({ body: 'Any thoughts?' }, { ...CTX, proofMetric: { value: 18 } });
    const hint = violationsToRepairHint(violations);
    expect(hint).toContain('missing_recipient_name');
    expect(hint).not.toContain('proof_metric_altered');
    // Stock phrases are soft, so they neither reject the copy nor get spent as
    // repair instructions — the one attempt is for defects with no good version.
    expect(hint).not.toContain('stock_any_thoughts');
  });

  it('returns an empty hint when nothing is hard', () => {
    expect(violationsToRepairHint([{ code: 'x', severity: 'soft' }])).toBe('');
  });
});


describe('firstNameOf', () => {
  // The greeting contract. Callers passed the whole prospectName, so "Hi Jordan,"
  // was rejected as a missing name and the repair attempt taught the model to
  // write "Hi Jordan Blake," — every email read like a mail merge, and the
  // prompts were then edited to demand the full name so the rejections stopped.
  it('takes the first token of a full name', () => {
    expect(firstNameOf('Jordan Blake')).toBe('Jordan');
    expect(firstNameOf('  Marta   Novak ')).toBe('Marta');
  });

  it('returns undefined for nothing usable', () => {
    expect(firstNameOf(undefined)).toBeUndefined();
    expect(firstNameOf('   ')).toBeUndefined();
  });

  // Taking the first token alone reproduced the mail-merge bug on a different
  // input shape: "Dr." became the name the model was told to greet.
  it('skips an honorific', () => {
    expect(firstNameOf('Dr. Maria van der Berg')).toBe('Maria');
    expect(firstNameOf('Mr. James Chen')).toBe('James');
    expect(firstNameOf('Ms. Priya Raman')).toBe('Priya');
    expect(firstNameOf('Prof Ada Lovelace')).toBe('Ada');
    expect(firstNameOf('Sir Alex Ferguson')).toBe('Alex');
  });

  it('reads the surname-first form', () => {
    expect(firstNameOf('van der Berg, Maria')).toBe('Maria');
    expect(firstNameOf('Chen, James')).toBe('James');
  });

  it('keeps names that are not Latin script or are already bare', () => {
    expect(firstNameOf('Прохор Иванов')).toBe('Прохор');
    expect(firstNameOf('MARIA GARCIA LOPEZ')).toBe('MARIA');
    expect(firstNameOf('Cher')).toBe('Cher');
  });

  it('gives up rather than enforcing an initial or punctuation', () => {
    // An unchecked greeting is a missed defect; a wrongly checked one is taught
    // to the model by the repair attempt.
    expect(firstNameOf('J. B.')).toBeUndefined();
    expect(firstNameOf('Dr.')).toBeUndefined();
    expect(firstNameOf('-')).toBeUndefined();
  });

  it('accepts the correct greeting for a name carrying an honorific', () => {
    const ctx = { recipientFirstName: firstNameOf('Dr. Maria van der Berg'), senderName: 'Alex Rivera' };
    const result = validateSingle({ body: 'Hi Maria,\n\nOne short thing about ramp.\n\nAlex' }, ctx);
    expect(result.violations.filter((v) => v.code === 'missing_recipient_name')).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('accepts a first-name greeting when the form held a full name', () => {
    const ctx = { recipientFirstName: firstNameOf('Jordan Blake'), senderName: 'Alex Rivera' };
    const result = validateSingle(
      { body: 'Hi Jordan,\n\nOne short thing about ramp.\n\nBest,\nAlex Rivera' },
      ctx,
    );
    expect(result.violations.filter((v) => v.code === 'missing_recipient_name')).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('still rejects a greeting that names someone else', () => {
    const ctx = { recipientFirstName: firstNameOf('Jordan Blake'), senderName: 'Alex Rivera' };
    const result = validateSingle(
      { body: 'Hi Morgan,\n\nOne short thing about ramp.\n\nBest,\nAlex Rivera' },
      ctx,
    );
    expect(result.violations.some((v) => v.code === 'missing_recipient_name')).toBe(true);
    expect(result.valid).toBe(false);
  });
});


describe('invented internal process', () => {
  const ctx = { recipientFirstName: 'Jordan', senderName: 'Alex' };
  const wrap = (line: string) => ({ body: `Hi Jordan,\n\n${line}\n\nBest,\nAlex` });

  // The dominant defect in both this system and the historical corpus: the
  // writer needs a felt problem, has only a public fact, and invents the rest.
  it('flags an assumed manual workflow', () => {
    const v = validateEmail(wrap('Right now you hunt through posts and reformat them by hand.'), ctx);
    expect(v.some((x) => x.code === 'assumed_manual_work')).toBe(true);
  });

  it('flags an assumed accountability claim', () => {
    const v = validateEmail(wrap('Reach is the one number you are judged on every quarter.'), ctx);
    expect(v.some((x) => x.code === 'assumed_accountability')).toBe(true);
  });

  it('flags an assumed time cost', () => {
    const v = validateEmail(wrap('You lose hours to collecting this every week.'), ctx);
    expect(v.some((x) => x.code === 'assumed_time_spent')).toBe(true);
  });

  // Measured, not enforced: these are heuristics over ordinary English, and a
  // hard failure here would reject copy for a guess.
  it('records them as soft so they never withhold copy', () => {
    const result = validateSingle(wrap('You lose hours to collecting this every week.'), ctx);
    expect(result.valid).toBe(true);
    expect(result.violations.every((x) => x.severity === 'soft')).toBe(true);
  });

  it('leaves an honest conditional alone', () => {
    const v = validateEmail(wrap('If that sits with your team rather than marketing, worth a look?'), ctx);
    expect(v.filter((x) => x.code.startsWith('assumed_'))).toEqual([]);
  });

  it('leaves a plain product sentence alone', () => {
    const v = validateEmail(wrap('Neurobound runs simulated calls against an AI prospect.'), ctx);
    expect(v.filter((x) => x.code.startsWith('assumed_'))).toEqual([]);
  });
});
