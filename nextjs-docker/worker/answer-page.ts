import { links, pathOf, textIn, type CopyKey } from '@/content/site';
import type { Message } from './message';

const escape = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/* The answer for a visitor without JavaScript: one line, and what can be done next. The form cannot be shown again with
   their words in it, so if it was not sent the words are here. */
export function answerPage(status: number, answer: CopyKey, given: Message): Response {
  const nonce = crypto.randomUUID();
  const { language, message } = given;
  const t = (key: CopyKey) => escape(textIn(language, key));
  const mail = `mailto:${links.email}?body=${encodeURIComponent(message)}`;
  const rest =
    answer !== 'notSent'
      ? ''
      : `<p><a href="${escape(mail)}">${t('sendYourself')}</a></p><pre>${escape(message)}</pre>`;
  const page = `<!doctype html>
<html lang="${language}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex">
<title>${t(answer)}</title>
<style nonce="${nonce}">
  body { max-width: 34em; margin: 20vh auto; padding: 0 24px; background: #0e1c29; color: #eaf1f7; font: 18px/1.5 system-ui; }
  a { color: inherit; }
  pre { white-space: pre-wrap; font: inherit; opacity: .8; }
</style>
<h1>${t(answer)}</h1>
${rest}
<p><a href="${pathOf[language]}">${t('home')}</a></p>
</html>`;
  return new Response(page, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
