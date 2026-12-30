import { expect, test as base, type Page } from '@playwright/test';

/* What the tests can ask the scene: see scene/probe.js. */
interface Probe {
  /** Where the camera is on its way: 0 the start, 2 the middle page, 3 the form, 4 the start again. */
  t: number;
  dest: number;
  /** How far it has swung past the stop where it has landed. */
  over: number;
  /** How often each moment has been heard. */
  sound: Record<string, number>;
  /** Whether the browser lets the page be heard. */
  soundRuns: boolean;
  /** Where the ember is, how large, how visible, how bright. */
  em: number[];
  /** How far it has got at the form: 0 away, 1 at the heading, 2 at the first line. */
  landed3: number;
  /** Where each spark in the air is. */
  sparks: [x: number, y: number][];
}

export const probe = (page: Page) =>
  page.evaluate(() => {
    const detail = {};
    document.querySelector('#site')!.dispatchEvent(new CustomEvent('em-probe', { detail }));
    return detail as Probe;
  });

/** Waits until the camera rests at a stop. */
export async function rests(page: Page, stop: number) {
  await expect
    .poll(
      async () => {
        const { t, dest } = await probe(page);
        return t === dest ? t : 'on its way';
      },
      { intervals: [100] },
    )
    .toBe(stop);
}

export async function openScene(page: Page, address = '/') {
  await page.goto(address);
  await expect(page.locator('#site')).toHaveClass(/\bon\b/);
}

/* Every test fails if there is an error on the console, as there is when the Content-Security-Policy stops
   something. */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const said: string[] = [];
      page.on('console', (message) => {
        /* one test leaves out a sound file, and the browser reports that by itself */
        const { url } = message.location();
        if (message.type() === 'error' && !url.includes('.m4a')) said.push(message.text());
      });
      page.on('pageerror', (error) => said.push(String(error)));
      await use();
      expect(said).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
