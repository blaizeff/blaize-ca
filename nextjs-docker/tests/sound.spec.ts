import type { Page } from '@playwright/test';
import { expect, openScene, probe, rests, test } from './scene';

const button = (page: Page) => page.locator('#snd');
const heard = async (page: Page) => (await probe(page)).sound;
const runs = async (page: Page) => (await probe(page)).soundRuns;

/** Which files are asked for, in their order. */
function watchFiles(page: Page) {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('.m4a')) asked.push(new URL(request.url()).pathname);
  });
  return asked;
}

/** Opens the scene and waits until the files are there. To the browser every look into the page from here is a press, so
 *  until then there is none. */
async function openUntouched(page: Page) {
  let files = 0;
  const there = page.waitForResponse((response) => response.url().includes('.m4a') && ++files === 2);
  await page.goto('/');
  await there;
  await page.waitForTimeout(500);
}

/** What the browser says about sound, warnings as well. */
function watchComplaints(page: Page) {
  const said: string[] = [];
  page.on('console', (message) => {
    if (/audio|autoplay|gesture/i.test(message.text())) said.push(message.text());
  });
  return said;
}

test('the sound is on from the first visit, and the page is sent that way', async ({ page, request }) => {
  for (const address of ['/', '/fr']) {
    expect(await (await request.get(address)).text()).toMatch(/<button[^>]*id="snd"[^>]*data-label="mute"/);
  }
  await openScene(page);
  await expect(button(page)).toBeVisible();
  await expect(button(page)).toHaveAccessibleName('Mute');
  await expect(button(page)).not.toHaveAttribute('aria-pressed');
});

test('scrolling alone is silent, and the first press opens the way', async ({ page }) => {
  const complaints = watchComplaints(page);
  await openUntouched(page);
  await page.mouse.move(640, 600);
  await page.mouse.wheel(0, 400);
  await rests(page, 2);
  /* the ember is still on its way to the button when the camera is there */
  await expect(page.locator('#talk')).toContainClass('ready');
  await page.waitForTimeout(500);
  expect(await runs(page)).toBe(false);
  expect(await heard(page)).toEqual({});

  await page.mouse.click(30, 400);
  await expect.poll(() => runs(page)).toBe(true);
  /* nothing that would have been heard before comes now */
  await page.waitForTimeout(1200);
  expect(await heard(page)).toEqual({});

  await page.locator('#talk').click();
  await rests(page, 3);
  await page.locator('#home').click();
  await rests(page, 0);
  expect((await heard(page)).home).toBe(1);
  expect(complaints).toEqual([]);
});

test('a key opens the way too', async ({ page }) => {
  await openUntouched(page);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => runs(page)).toBe(true);
});

test('the first press is heard itself: the flame is held', async ({ page }) => {
  await openUntouched(page);
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height * 0.35);
  await page.mouse.down();
  await expect.poll(() => heard(page)).toEqual({ draw: 1 });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await expect.poll(() => heard(page)).toEqual({ draw: 1, flare: 1 });
});

test('pressing Mute first turns it off, and that is remembered in both languages', async ({ page }) => {
  const asked = watchFiles(page);
  await openUntouched(page);
  await button(page).click();
  await expect(button(page)).toHaveAccessibleName('Unmute');
  await page.mouse.click(30, 400);
  expect(await runs(page)).toBe(false);

  /* on the next visit it is never seen in the other state */
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const it = document.querySelector<HTMLElement>('#snd');
      if (it && !it.hidden) seen.push(it.dataset.label!);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  asked.length = 0;
  for (const address of ['/fr', '/']) {
    await openScene(page, address);
    await expect(button(page)).toHaveAccessibleName(address === '/' ? 'Unmute' : 'Activer le son');
    await page.mouse.click(30, 400);
    await page.waitForTimeout(1000);
    expect(await runs(page)).toBe(false);
    expect(await page.evaluate(() => new Set((window as unknown as { seen: string[] }).seen).size)).toBe(1);
  }
  expect(asked).toEqual([]);

  await page.locator('.lg[data-lg=fr]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(button(page)).toHaveAccessibleName('Activer le son');

  /* a small flame says that it is on again */
  await button(page).click();
  await expect(button(page)).toHaveAccessibleName('Couper le son');
  await expect.poll(async () => (await heard(page)).catch).toBeGreaterThan(0);
  await openScene(page);
  await expect(button(page)).toHaveAccessibleName('Mute');
});

test('the two files are fetched once, after everything else', async ({ page }) => {
  const asked = watchFiles(page);
  const answer = page.waitForResponse('**/*.m4a');
  await openUntouched(page);
  expect((await answer).headers()['cache-control']).toContain('immutable');
  expect(asked).toHaveLength(2);
  await page.locator('#fuse').click();
  await rests(page, 2);
  await expect.poll(() => runs(page)).toBe(true);
  expect(asked).toHaveLength(2);
});

test('the next press asks for a file that has not come, and for no other', async ({ page }) => {
  const asked = watchFiles(page);
  await page.route('**/*.m4a', (route) => (asked.length === 2 ? route.abort() : route.continue()));
  await page.goto('/');
  await expect.poll(() => asked.length).toBe(2);
  await page.waitForTimeout(500);
  await page.mouse.click(30, 400);
  await expect.poll(() => asked.length).toBe(3);
  expect(asked[2]).toBe(asked[1]);
  expect(asked[1]).not.toBe(asked[0]);
});

test('whoever saves data gets the files with the first press', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'connection', { value: { saveData: true } }),
  );
  const asked = watchFiles(page);
  await page.goto('/');
  await page.waitForTimeout(6000);
  expect(asked).toEqual([]);
  await page.mouse.click(30, 400);
  await expect.poll(() => asked.length).toBe(2);
});

test('the text version fetches nothing and is silent', async ({ page }) => {
  await openScene(page);
  await page.locator('#mode').click();
  await page.waitForTimeout(500);
  await page.addInitScript(() => sessionStorage.setItem('blaize.place', '{"at":0,"text":true}'));
  const asked = watchFiles(page);
  await page.reload();
  await expect(page.locator('#mode')).toBeVisible();
  await page.mouse.click(30, 400);
  await page.waitForTimeout(1500);
  expect(asked).toEqual([]);
  await expect(button(page)).toBeHidden();
  /* and the scene brings the sound with it */
  await page.locator('#mode').click();
  await expect.poll(() => runs(page)).toBe(true);
});
