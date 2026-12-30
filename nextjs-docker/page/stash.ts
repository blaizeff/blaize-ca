/* What this tab keeps while it is open: a half-written message, and where the visitor is, so that a reload loses
   neither. A frame may refuse to store anything. Then nothing is kept, and nothing breaks. */
export function keep(key: 'draft' | 'place', value: unknown) {
  try {
    sessionStorage.setItem(`blaize.${key}`, JSON.stringify(value));
  } catch {
    /* not allowed here */
  }
}

export function kept<T>(key: 'draft' | 'place'): Partial<T> {
  try {
    return JSON.parse(sessionStorage.getItem(`blaize.${key}`) || '{}');
  } catch {
    return {};
  }
}

/* Kept from one visit to the next, for both languages, and only if someone has turned the sound off. */
export function rememberSound(on: boolean) {
  try {
    if (on) localStorage.removeItem('blaize.sound');
    else localStorage.setItem('blaize.sound', 'off');
  } catch {
    /* not allowed here */
  }
}

export function soundWanted() {
  try {
    return localStorage.getItem('blaize.sound') !== 'off';
  } catch {
    return true;
  }
}
