import type { Env } from './env';

/* How a message leaves the site. This file is the only one that knows which service sends it: to use another one,
   write another `deliver`. */

export interface Email {
  subject: string;
  text: string;
  replyTo: string;
}

/** Sends the email through Resend (https://resend.com/docs/api-reference/emails/send-email). Throws unless Resend has
 *  accepted it: whoever calls this may only say "sent" if it returns. */
export async function deliver({ subject, text, replyTo }: Email, env: Env): Promise<void> {
  const { RESEND_API_KEY: key, MESSAGE_FROM: from, MESSAGE_TO: to } = env;
  if (!key || !from || !to) throw new Error('Email is not set up: see .env.example');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'User-Agent': 'contact-form/1.0',
    },
    body: JSON.stringify({ from, to: [to], reply_to: replyTo, subject, text }),
    signal: AbortSignal.timeout(8_000),
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer?.id) {
    throw new Error(`Resend answered ${response.status}: ${answer?.message ?? 'no id'}`);
  }
}
