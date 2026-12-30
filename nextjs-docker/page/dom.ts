import type { Stop } from './arrival';

/* The parts of the page that the scripts work with. All of them are in the markup from the start. */

export const $ = <E extends Element = HTMLElement>(selector: string, root: ParentNode = document) =>
  root.querySelector(selector) as E;
export const $$ = <E extends Element = HTMLElement>(selector: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<E>(selector));

export const site = $('#site');

/* In the text version the three parts follow each other, in the flight each is a place of its own. */
export const sections: Record<Stop, HTMLElement> = { 0: $('#start'), 2: $('#work'), 3: $('#contact') };
export const headings: Record<Stop, HTMLElement> = { 0: $('#h-start'), 2: $('#h-work'), 3: $('#h-contact') };

export const howLine = $('#how');
export const behindLine = $('#behind');
export const talkButton = $('#talk');

export const form = $<HTMLFormElement>('#write');
export const messageField = $<HTMLTextAreaElement>('#msg');
export const emailField = $<HTMLInputElement>('#from');
export const messageBox = messageField.closest<HTMLElement>('.fld')!;
export const emailBox = emailField.closest<HTMLElement>('.fld')!;
export const sendButton = $<HTMLButtonElement>('#send');
export const note = $('#note');

export const copyButton = $<HTMLButtonElement>('#copy');
export const addressText = $('#addr span');

/* The names of the stars are written into this. */
export const namesBox = $('#names');
export const waysBox = $('#ways');
