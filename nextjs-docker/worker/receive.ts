import type { CopyKey } from '@/content/site';
import { isEmail } from '@/content/message';
import { answerPage } from './answer-page';
import { deliver } from './email';
import type { Env } from './env';
import { isComplete, isForm, readMessage, type Message } from './message';

type Outcome = [status: number, answer: CopyKey];

async function handle(given: Message, visitor: string, env: Env): Promise<Outcome> {
  if (!isComplete(given)) return [400, isEmail(given.email) ? 'needMessage' : 'needEmail'];
  if (!(await env.MESSAGES.limit({ key: visitor })).success) return [429, 'notSent'];
  /* Most likely a machine. But a browser can have filled that field in for a person, so nobody is told that a message
     was sent when it wasn't: the answer is that of any other failure, and leaves them their own mail. */
  if (given.trapped) {
    console.warn('A message was not sent: the hidden field was filled in.');
    return [502, 'notSent'];
  }
  try {
    await deliver(
      {
        subject: `Message from ${given.email}`,
        text: `${given.message}\n\n${given.email} (${given.language})`,
        replyTo: given.email,
      },
      env,
    );
    return [200, 'sent'];
  } catch (error) {
    console.error('A message was not sent.', String(error));
    return [502, 'notSent'];
  }
}

/** Takes what the form sends. */
export async function receive(request: Request, env: Env): Promise<Response> {
  const from = request.headers.get('sec-fetch-site');
  if (from && from !== 'same-origin') return Response.json({ sent: false }, { status: 403 });

  const given = await readMessage(request);
  if (!given) return Response.json({ sent: false }, { status: 400 });

  const visitor = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const [status, answer] = await handle(given, visitor, env);
  if (isForm(request)) return answerPage(status, answer, given);
  return Response.json({ sent: answer === 'sent' }, { status, headers: { 'Cache-Control': 'no-store' } });
}
