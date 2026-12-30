import { links } from '@/content/site';
import { addressText, copyButton, emailField, messageField } from './dom';
import { effects } from './effects';
import { text } from './language';
import { TIME } from './timing';
import { reheat, say } from './voice';

type CopyState = 'copy' | 'copied' | 'selected';
let copyState: CopyState = 'copy';
let timer: ReturnType<typeof setTimeout>;

export function showCopyState() {
  copyButton.dataset.tip = text(copyState);
}

function tell(now: CopyState) {
  copyState = now;
  showCopyState();
  copyButton.classList.toggle('done', now === 'copied');
  copyButton.classList.toggle('told', now !== 'copy');
  clearTimeout(timer);
  if (now === 'copy') return;
  say(text(now));
  timer = setTimeout(() => tell('copy'), 1000 * TIME.done);
}

function copied() {
  tell('copied');
  reheat(copyButton);
  effects.copied();
}

/* Where the clipboard is refused, the address is selected and copied the old way. If that is refused as well, it stays
   selected, ready for the visitor's own command. */
function copySelected() {
  const field = document.activeElement;
  const caret =
    field === messageField ? ([messageField.selectionStart, messageField.selectionEnd] as const) : null;
  const selection = window.getSelection()!;
  const range = document.createRange();
  range.selectNodeContents(addressText);
  selection.removeAllRanges();
  selection.addRange(range);
  let done = false;
  try {
    done = document.execCommand('copy');
  } catch {
    /* refused as well */
  }
  if (!done) {
    tell('selected');
    return;
  }
  selection.removeAllRanges();
  if (caret || field === emailField) (field as HTMLElement).focus({ preventScroll: true });
  if (caret) messageField.setSelectionRange(...caret);
  copied();
}

export function listenToCopy() {
  copyButton.addEventListener('click', () => {
    if (navigator.clipboard) navigator.clipboard.writeText(links.email).then(copied, copySelected);
    else copySelected();
  });
}
