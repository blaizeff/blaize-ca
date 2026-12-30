import { isEmail } from '@/content/message';
import { links, type CopyKey } from '@/content/site';
import { $, emailBox, emailField, form, messageBox, messageField, note, sendButton } from './dom';
import { effects } from './effects';
import { text } from './language';
import { fitRows, showLine } from './message-box';
import { keep, kept } from './stash';
import { state } from './state';
import { reheat } from './voice';

interface Draft {
  message: string;
  email: string;
}

const fields = [
  { field: messageField, box: messageBox, error: $('#e-msg'), code: '' as CopyKey | '' },
  { field: emailField, box: emailBox, error: $('#e-from'), code: '' as CopyKey | '' },
];
const [message, email] = fields;

const hasMessage = () => messageField.value.trim() !== '';
const hasEmail = () => isEmail(emailField.value);
export const isWritten = () => hasMessage() || emailField.value.trim() !== '';

/* ---------- what is missing ---------- */
function setError(entry: (typeof fields)[number], code: CopyKey | '') {
  entry.code = code;
  entry.error.textContent = code && text(code);
  entry.box.classList.toggle('bad', code !== '');
  if (code) {
    entry.field.setAttribute('aria-invalid', 'true');
    reheat(entry.error);
  } else entry.field.removeAttribute('aria-invalid');
}

export function showErrors() {
  for (const { error, code } of fields) error.textContent = code && text(code);
}

/* ---------- the answer after Send ---------- */
let answer: 'sent' | 'notSent' | null = null;

/* When it could not be sent from here, the visitor's own mail program can: with the message already in it. */
function mailLink() {
  const link = document.createElement('a');
  link.href = `mailto:${links.email}?body=${encodeURIComponent(messageField.value.replace(/\n/g, '\r\n'))}`;
  link.textContent = text('sendYourself');
  return link;
}

export function showNote() {
  if (!answer) note.replaceChildren();
  else if (answer === 'sent') note.textContent = text('sent');
  else {
    const said = document.createElement('span');
    said.textContent = text('notSent');
    note.replaceChildren(said, ' ', mailLink());
  }
}

function setNote(now: typeof answer) {
  if (!now && !answer) return;
  answer = now;
  state.noteShown = now !== null;
  showNote();
  if (now) reheat(note);
}

/* ---------- the one thing to do next: the line of the message, then the line of the address, then Send ---------- */
export function markNext() {
  const active = document.activeElement;
  let next: typeof state.next = 'from';
  if (answer === 'sent' && !hasMessage()) next = active === messageField ? 'msg' : '';
  else if (hasMessage() && hasEmail()) next = 'send';
  else if (active !== emailField && (active === messageField || !hasMessage())) next = 'msg';
  if (next === state.next) return;
  state.next = next;
  messageBox.classList.toggle('next', next === 'msg');
  emailBox.classList.toggle('next', next === 'from');
  sendButton.classList.toggle('ready', next === 'send');
  effects.next();
}

/* ---------- sending ---------- */

/* True only if the server says that the message has been accepted for delivery. */
async function deliver(): Promise<boolean> {
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
      signal: AbortSignal.timeout(12_000),
    });
    return response.ok && (await response.json()).sent === true;
  } catch {
    return false;
  }
}

async function send(event: Event) {
  event.preventDefault();
  if (state.sending) return;
  setError(message, hasMessage() ? '' : 'needMessage');
  setError(email, hasEmail() ? '' : 'needEmail');
  const missing = fields.find(({ code }) => code);
  if (missing) {
    missing.field.focus({ preventScroll: effects.on });
    effects.sputter();
    return;
  }

  state.sending = true;
  const written = messageField.value;
  setNote(null);
  sendButton.classList.add('busy');
  try {
    const delivery = deliver();
    const [sent] = await Promise.all([delivery, effects.send(delivery)]);
    if (sent) {
      /* what was written in the meantime has not been sent */
      const { value } = messageField;
      if (value.startsWith(written)) messageField.value = value.slice(written.length);
      keepDraft();
      if (fitRows()) effects.grew();
    }
    setNote(sent ? 'sent' : 'notSent');
    markNext();
    effects.said();
  } finally {
    state.sending = false;
    sendButton.classList.remove('busy');
  }
}

/* ---------- the draft ---------- */
const keepDraft = () => keep('draft', { message: messageField.value, email: emailField.value });

export function listenToForm() {
  const draft = kept<Draft>('draft');
  messageField.value ||= draft.message ?? '';
  emailField.value ||= draft.email ?? '';

  messageField.addEventListener('input', (event) => {
    keepDraft();
    if (hasMessage()) setError(message, '');
    setNote(null);
    if (fitRows()) effects.grew();
    showLine();
    requestAnimationFrame(showLine);
    markNext();
    effects.feed(event as InputEvent);
  });
  emailField.addEventListener('input', () => {
    keepDraft();
    if (email.code && hasEmail()) setError(email, '');
    setNote(null);
    markNext();
  });
  emailField.addEventListener('blur', () => {
    if (emailField.value.trim() && !hasEmail() && !state.sending) setError(email, 'needEmail');
  });
  for (const { field } of fields) {
    field.addEventListener('focus', () => {
      markNext();
      effects.writeFocus(field);
    });
    field.addEventListener('blur', () => {
      setTimeout(markNext);
      effects.writeFocus(null);
    });
  }
  document.addEventListener('selectionchange', showLine);
  form.addEventListener('submit', send);

  fitRows();
  markNext();
}
