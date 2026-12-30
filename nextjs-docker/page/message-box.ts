import { messageField, site } from './dom';
import { clamp } from './math';
import { state } from './state';

/* The message box. It grows by a line at a time, as far as there is room for it, and scrolls after that. */

/** True if it has another height now. */
export function fitRows() {
  const style = getComputedStyle(messageField);
  const lineHeight = parseFloat(style.lineHeight) || 27;
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const least = +style.getPropertyValue('--r0') || 4;
  const height = messageField.style.height;
  messageField.style.height = '0';
  const needed = Math.max(1, Math.round((messageField.scrollHeight - padding) / lineHeight));
  messageField.style.height = height;
  state.usedRows = needed;
  const rows = clamp(needed, least, Math.max(least, state.mostRows));
  messageField.classList.toggle('long', needed > rows);
  if (rows === state.rows) return false;
  state.rows = rows;
  messageField.style.setProperty('--rows', String(rows));
  return true;
}

/* A browser does not say where the caret is, or where a letter stands. An unseen copy of the field does. */
function unseenCopy() {
  const copy = document.createElement('div');
  copy.className = 'mirror';
  copy.setAttribute('aria-hidden', 'true');
  site.append(copy);
  return copy;
}
const caretMirror = unseenCopy();
export const letterMirror = unseenCopy();

const mirrored = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'tabSize',
] as const;

/** Writes the text into a copy of the field. Gives back how high a line is. */
export function mirrorText(text: string, mirror: HTMLElement) {
  const style = getComputedStyle(messageField);
  for (const property of mirrored) mirror.style[property] = style[property];
  mirror.style.width = `${messageField.clientWidth}px`;
  mirror.textContent = text;
  return parseFloat(style.lineHeight) || 28;
}

/** Where the caret is: x, the middle of its line, and how high a line is. */
export function caretPoint(at = messageField.selectionEnd || 0): [number, number, number] {
  const lineHeight = mirrorText(messageField.value.slice(0, at), caretMirror);
  const mark = document.createElement('span');
  mark.textContent = '\u200b';
  caretMirror.append(mark, document.createTextNode(messageField.value.slice(at) || ' '));
  const box = messageField.getBoundingClientRect();
  return [
    box.left + Math.min(mark.offsetLeft, messageField.clientWidth),
    box.top + mark.offsetTop - messageField.scrollTop + lineHeight / 2,
    lineHeight,
  ];
}

/* A browser brings the caret into view, and no more: in a box that scrolls it leaves the tails of the letters under
   the edge. Here the line being written is always in sight as a whole, with the room under it. */
export function showLine() {
  const writing =
    document.activeElement === messageField && messageField.selectionStart === messageField.selectionEnd;
  if (!writing || !messageField.classList.contains('long')) return;
  const [, y, lineHeight] = caretPoint();
  const padding = parseFloat(getComputedStyle(messageField).paddingBottom);
  const top = y - lineHeight / 2 - messageField.getBoundingClientRect().top;
  const lowest = messageField.clientHeight - padding - lineHeight;
  const by = top > lowest ? top - lowest : top < padding ? top - padding : 0;
  if (Math.abs(by) > 0.5) messageField.scrollTop += by;
}
