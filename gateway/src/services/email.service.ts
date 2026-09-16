import { config } from '../config.js';
import { logger } from '../lib/logger.js';

// Transactional email via Resend's REST API. Plain fetch rather than the SDK —
// three templates do not justify another dependency to keep pinned.
const RESEND_ENDPOINT = 'https://api.resend.com/emails';

const BRAND = 'Neurobound';

export type EmailLanguage = 'en' | 'de' | 'ru' | 'uk';

function normaliseLanguage(language: string | null | undefined): EmailLanguage {
  if (language === 'de' || language === 'ru' || language === 'uk') return language;
  return 'en';
}

interface Template {
  subject: string;
  heading: string;
  body: string;
  action: string;
  ignore: string;
}

type TemplateKey = 'reset' | 'magicLink' | 'invite';

const TEMPLATES: Record<TemplateKey, Record<EmailLanguage, Template>> = {
  reset: {
    en: {
      subject: `Reset your ${BRAND} password`,
      heading: 'Reset your password',
      body: `Someone requested a password reset for your ${BRAND} account. The link expires in one hour.`,
      action: 'Set a new password',
      ignore: 'If this was not you, you can safely ignore this email.',
    },
    de: {
      subject: `${BRAND}-Passwort zurücksetzen`,
      heading: 'Passwort zurücksetzen',
      body: `Für Ihr ${BRAND}-Konto wurde ein Zurücksetzen des Passworts angefordert. Der Link ist eine Stunde gültig.`,
      action: 'Neues Passwort festlegen',
      ignore: 'Falls Sie das nicht waren, können Sie diese E-Mail ignorieren.',
    },
    ru: {
      subject: `Сброс пароля ${BRAND}`,
      heading: 'Сброс пароля',
      body: `Поступил запрос на сброс пароля для вашей учётной записи ${BRAND}. Ссылка действует один час.`,
      action: 'Задать новый пароль',
      ignore: 'Если это были не вы, просто проигнорируйте это письмо.',
    },
    uk: {
      subject: `Скидання пароля ${BRAND}`,
      heading: 'Скидання пароля',
      body: `Надійшов запит на скидання пароля для вашого облікового запису ${BRAND}. Посилання дійсне одну годину.`,
      action: 'Встановити новий пароль',
      ignore: 'Якщо це були не ви, просто проігноруйте цей лист.',
    },
  },
  magicLink: {
    en: {
      subject: `Your ${BRAND} sign-in link`,
      heading: 'Sign in',
      body: `Use the link below to sign in to ${BRAND}. It expires shortly and works once.`,
      action: 'Sign in',
      ignore: 'If this was not you, you can safely ignore this email.',
    },
    de: {
      subject: `Ihr ${BRAND}-Anmeldelink`,
      heading: 'Anmelden',
      body: `Melden Sie sich über den folgenden Link bei ${BRAND} an. Er läuft bald ab und funktioniert einmal.`,
      action: 'Anmelden',
      ignore: 'Falls Sie das nicht waren, können Sie diese E-Mail ignorieren.',
    },
    ru: {
      subject: `Ссылка для входа в ${BRAND}`,
      heading: 'Вход',
      body: `Используйте ссылку ниже, чтобы войти в ${BRAND}. Она действует недолго и только один раз.`,
      action: 'Войти',
      ignore: 'Если это были не вы, просто проигнорируйте это письмо.',
    },
    uk: {
      subject: `Посилання для входу в ${BRAND}`,
      heading: 'Вхід',
      body: `Скористайтеся посиланням нижче, щоб увійти в ${BRAND}. Воно діє недовго і лише один раз.`,
      action: 'Увійти',
      ignore: 'Якщо це були не ви, просто проігноруйте цей лист.',
    },
  },
  invite: {
    en: {
      subject: `You have been invited to ${BRAND}`,
      heading: 'Welcome',
      body: `You have been invited to ${BRAND}. Choose a password to activate your account.`,
      action: 'Set your password',
      ignore: 'If you were not expecting this invitation, you can ignore this email.',
    },
    de: {
      subject: `Sie wurden zu ${BRAND} eingeladen`,
      heading: 'Willkommen',
      body: `Sie wurden zu ${BRAND} eingeladen. Wählen Sie ein Passwort, um Ihr Konto zu aktivieren.`,
      action: 'Passwort festlegen',
      ignore: 'Falls Sie diese Einladung nicht erwartet haben, können Sie diese E-Mail ignorieren.',
    },
    ru: {
      subject: `Вас пригласили в ${BRAND}`,
      heading: 'Добро пожаловать',
      body: `Вас пригласили в ${BRAND}. Выберите пароль, чтобы активировать учётную запись.`,
      action: 'Задать пароль',
      ignore: 'Если вы не ожидали это приглашение, просто проигнорируйте письмо.',
    },
    uk: {
      subject: `Вас запросили до ${BRAND}`,
      heading: 'Ласкаво просимо',
      body: `Вас запросили до ${BRAND}. Оберіть пароль, щоб активувати обліковий запис.`,
      action: 'Встановити пароль',
      ignore: 'Якщо ви не очікували це запрошення, просто проігноруйте лист.',
    },
  },
};

/**
 * The demo sign-in code.
 *
 * A separate type rather than a fourth `TemplateKey`, because every `Template` is
 * built around an action URL — `renderHtml` emits a button and repeats the link in
 * the footer — and a one-time code has no URL at all. `subject` is a function of
 * the code so it can carry it: a code in the subject line measurably improves
 * completion, and it is what every provider does.
 */
interface OtpTemplate {
  subject: (code: string) => string;
  heading: string;
  body: string;
  expiry: string;
  ignore: string;
}

const OTP_TEMPLATES: Record<EmailLanguage, OtpTemplate> = {
  en: {
    subject: (code) => `Your ${BRAND} code: ${code}`,
    heading: 'Your sign-in code',
    body: `Enter this code on the ${BRAND} page to start your demo.`,
    expiry: 'The code expires in 10 minutes.',
    ignore: 'If you did not request this, you can safely ignore this email.',
  },
  de: {
    subject: (code) => `Ihr ${BRAND}-Code: ${code}`,
    heading: 'Ihr Anmeldecode',
    body: `Geben Sie diesen Code auf der ${BRAND}-Seite ein, um Ihre Demo zu starten.`,
    expiry: 'Der Code ist 10 Minuten gültig.',
    ignore: 'Falls Sie das nicht angefordert haben, können Sie diese E-Mail ignorieren.',
  },
  ru: {
    subject: (code) => `Ваш код ${BRAND}: ${code}`,
    heading: 'Код для входа',
    body: `Введите этот код на странице ${BRAND}, чтобы начать демо.`,
    expiry: 'Код действует 10 минут.',
    ignore: 'Если вы этого не запрашивали, просто проигнорируйте письмо.',
  },
  uk: {
    subject: (code) => `Ваш код ${BRAND}: ${code}`,
    heading: 'Код для входу',
    body: `Введіть цей код на сторінці ${BRAND}, щоб почати демо.`,
    expiry: 'Код дійсний 10 хвилин.',
    ignore: 'Якщо ви цього не запитували, просто проігноруйте лист.',
  },
};

// Only the lead notification needs this: it is the one template whose values come
// from an unauthenticated stranger rather than from our own tokens.
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHtml(t: Template, url: string): string {
  return `<!doctype html>
<html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#f6f7f9;padding:32px">
  <table role="presentation" style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
    <tr><td>
      <h1 style="margin:0 0 12px;font-size:20px;color:#111">${t.heading}</h1>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#444">${t.body}</p>
      <a href="${url}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:600">${t.action}</a>
      <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#888">${t.ignore}</p>
      <p style="margin:8px 0 0;font-size:12px;color:#aaa;word-break:break-all">${url}</p>
    </td></tr>
  </table>
</body></html>`;
}

async function sendEmail(to: string, template: Template, url: string): Promise<void> {
  if (!config.RESEND_API_KEY) {
    // Not configured (local dev): log the link so the flow stays testable.
    logger.warn({ to, subject: template.subject, url }, 'RESEND_API_KEY unset — email not sent');
    return;
  }

  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.EMAIL_FROM,
      to: [to],
      subject: template.subject,
      html: renderHtml(template, url),
      text: `${template.body}\n\n${template.action}: ${url}\n\n${template.ignore}`,
    }),
  });

  if (!res.ok) {
    // Never log the URL on failure — a reset link is a bearer credential.
    const detail = await res.text().catch(() => '');
    logger.error({ to, status: res.status, detail: detail.slice(0, 300) }, 'resend send failed');
    throw new Error(`Failed to send email (${res.status})`);
  }

  logger.info({ to, subject: template.subject }, 'email sent');
}

/**
 * Notifies sales that someone applied through the public form.
 *
 * Deliberately not a `Template`: those are single-language link emails aimed at the
 * recipient of an account action, and this one is an internal digest with no button
 * to press. It reuses the Resend transport and the same "unset key = log, never
 * throw" contract — the application is already stored by the time this runs, so a
 * notification failure must never surface as a failed submission.
 */
export async function sendLeadApplicationEmail(lead: {
  fullName: string;
  email: string;
  company: string;
  teamSize: string;
  phone: string | null;
  message: string;
  locale: string | null;
  pageUrl: string | null;
}): Promise<void> {
  if (!config.SALES_INBOX_EMAIL) {
    logger.warn({ company: lead.company }, 'SALES_INBOX_EMAIL unset — lead notification not sent');
    return;
  }

  const subject = `New client application — ${lead.company} (${lead.teamSize})`;
  const rows: [string, string][] = [
    ['Name', lead.fullName],
    ['Email', lead.email],
    ['Company', lead.company],
    ['Team size', lead.teamSize],
    ['Phone', lead.phone ?? '—'],
    ['Page', lead.pageUrl ?? '—'],
    ['Locale', lead.locale ?? '—'],
  ];

  const text = [...rows.map(([k, v]) => `${k}: ${v}`), '', lead.message].join('\n');

  if (!config.RESEND_API_KEY) {
    logger.warn({ subject }, 'RESEND_API_KEY unset — email not sent');
    logger.info({ lead: text }, 'lead application received');
    return;
  }

  const html = `<!doctype html>
<html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#f6f7f9;padding:32px">
  <table role="presentation" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
    <tr><td>
      <h1 style="margin:0 0 16px;font-size:20px;color:#111">New client application</h1>
      <table role="presentation" style="width:100%;font-size:14px;color:#444;border-collapse:collapse">
        ${rows
          .map(
            ([label, value]) =>
              `<tr><td style="padding:4px 12px 4px 0;color:#888;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`,
          )
          .join('')}
      </table>
      <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#444;white-space:pre-wrap">${escapeHtml(lead.message)}</p>
    </td></tr>
  </table>
</body></html>`;

  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.EMAIL_FROM,
      to: [config.SALES_INBOX_EMAIL],
      // So a reply goes to the applicant rather than the no-reply sender.
      reply_to: lead.email,
      subject,
      html,
      text,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    logger.error(
      { status: res.status, detail: detail.slice(0, 300) },
      'resend lead notification failed',
    );
    throw new Error(`Failed to send lead notification (${res.status})`);
  }

  logger.info({ subject }, 'lead notification sent');
}

/**
 * The code block. Exported for the test, which asserts the code is present and
 * that the markup contains no `href` — a link here would be a second, unintended
 * way in, and the whole point of a code is that there isn't one.
 */
export function renderOtpHtml(
  t: OtpTemplate,
  code: string,
): { html: string; text: string } {
  const safeCode = escapeHtml(code);
  const html = `<!doctype html>
<html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#f6f7f9;padding:32px">
  <table role="presentation" style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
    <tr><td>
      <h1 style="margin:0 0 12px;font-size:20px;color:#111">${t.heading}</h1>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#444">${t.body}</p>
      <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#111;background:#f6f7f9;border-radius:8px;padding:16px;text-align:center">${safeCode}</div>
      <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#888">${t.expiry}</p>
      <p style="margin:8px 0 0;font-size:12px;line-height:1.6;color:#888">${t.ignore}</p>
    </td></tr>
  </table>
</body></html>`;

  return { html, text: `${t.body}\n\n${code}\n\n${t.expiry}\n\n${t.ignore}` };
}

/** Exported for the test that asserts all four languages are present. */
export function otpTemplateFor(language?: string | null): OtpTemplate {
  return OTP_TEMPLATES[normaliseLanguage(language)];
}

/**
 * The demo funnel's sign-in code.
 *
 * Keeps the same "unset key = log and return, never throw" contract as `sendEmail`
 * — with RESEND_API_KEY unset the logged code *is* the local verification path for
 * the whole funnel.
 */
export async function sendDemoOtpEmail(
  to: string,
  code: string,
  language?: string | null,
): Promise<void> {
  const template = otpTemplateFor(language);
  const subject = template.subject(code);
  const { html, text } = renderOtpHtml(template, code);

  if (!config.RESEND_API_KEY) {
    logger.warn({ to, code }, 'RESEND_API_KEY unset — demo OTP not sent, code logged instead');
    return;
  }

  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: config.EMAIL_FROM, to: [to], subject, html, text }),
  });

  if (!res.ok) {
    // Never log the code on failure — it is a live credential for ten minutes.
    const detail = await res.text().catch(() => '');
    logger.error({ to, status: res.status, detail: detail.slice(0, 300) }, 'resend otp send failed');
    throw new Error(`Failed to send email (${res.status})`);
  }

  logger.info({ to }, 'demo otp sent');
}

export async function sendResetPasswordEmail(
  to: string,
  url: string,
  language?: string | null,
): Promise<void> {
  await sendEmail(to, TEMPLATES.reset[normaliseLanguage(language)], url);
}

export async function sendMagicLinkEmail(
  to: string,
  url: string,
  language?: string | null,
): Promise<void> {
  await sendEmail(to, TEMPLATES.magicLink[normaliseLanguage(language)], url);
}

export async function sendInviteEmail(
  to: string,
  url: string,
  language?: string | null,
): Promise<void> {
  await sendEmail(to, TEMPLATES.invite[normaliseLanguage(language)], url);
}
