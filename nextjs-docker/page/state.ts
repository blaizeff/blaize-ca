import type { Language } from '@/content/site';

const query = (text: string) => window.matchMedia(text);
export const lessMotion = query('(prefers-reduced-motion: reduce)');
export const noHover = query('(hover: none), (pointer: coarse)');

/* What the page and the scene both have to know. */
export const state = {
  reducedMotion: lessMotion.matches,
  /** The language on the page, and the one that was asked for last. */
  language: document.documentElement.lang as Language,
  wanted: document.documentElement.lang as Language,
  /** The one thing to do next in the form: only that is lit. Empty right after sending. */
  next: '' as '' | 'msg' | 'from' | 'send',
  sending: false,
  /** The answer after Send is on the page. */
  noteShown: false,
  /** Rows the message box has, rows it may have, rows the words take. */
  rows: 0,
  mostRows: 12,
  usedRows: 1,
  /** Which of the four phrases is touched, or -1. */
  touched: -1,
  /** What the visitor last pressed with: mouse, touch or pen. */
  pointer: '',
  /** The text version was chosen, not a fallback. */
  textByChoice: false,
};
