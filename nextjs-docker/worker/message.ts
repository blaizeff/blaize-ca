import { isEmail, limits } from '@/content/message';
import { languages, type Language } from '@/content/site';

export interface Message {
  message: string;
  email: string;
  language: Language;
  /** The field that people do not see was filled in. */
  trapped: boolean;
}

/* With every letter as four bytes there is still room for the longest message. */
const maxBytes = 4 * (limits.message + limits.email) + 2048;

async function readBody(request: Request): Promise<string | null> {
  if (!request.body) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > maxBytes * (isForm(request) ? 3 : 1)) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** The form without a script sends itself as a form does, the page's script sends JSON. */
export const isForm = (request: Request) =>
  (request.headers.get('content-type') ?? '').startsWith('application/x-www-form-urlencoded');

/** What was sent, or null if it is not something that the form can send. */
export async function readMessage(request: Request): Promise<Message | null> {
  const body = await readBody(request);
  if (!body) return null;
  let fields: Record<string, unknown>;
  try {
    fields = isForm(request) ? Object.fromEntries(new URLSearchParams(body)) : JSON.parse(body);
  } catch {
    return null;
  }
  const { message, email, language, 'leave-empty': trap } = fields ?? {};
  if (typeof message !== 'string' || typeof email !== 'string') return null;

  const known = languages.find((each) => each === language) ?? 'en';
  return { message: message.trim(), email: email.trim(), language: known, trapped: Boolean(trap) };
}

/* A browser counts a line break as one letter, and sends two. */
const lengthOf = (text: string) => text.replace(/\r\n/g, '\n').length;

export const isComplete = ({ message, email }: Message) =>
  message !== '' && lengthOf(message) <= limits.message && email.length <= limits.email && isEmail(email);
