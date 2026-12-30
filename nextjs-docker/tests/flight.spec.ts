import { expect, openScene, probe, rests, test } from './scene';

test('a key is a stop, there and back', async ({ page }) => {
  await openScene(page);
  for (const [key, stop] of [
    ['ArrowDown', 2],
    ['ArrowDown', 3],
    ['ArrowUp', 2],
    ['ArrowUp', 0],
  ] as const) {
    await page.keyboard.press(key);
    await rests(page, stop);
    await page.waitForTimeout(700); /* a key is only taken once one could have read something */
  }
});

test('one flick of the wheel is one stop, however long it runs on', async ({ page }) => {
  await openScene(page);
  await page.mouse.move(640, 600);
  /* as a trackpad sends it: it swells for a moment, and fades for a second */
  for (let i = 1; i <= 60; i++) {
    await page.mouse.wheel(0, 44 * Math.min(1, i / 5) * Math.exp(-i / 14));
    await page.waitForTimeout(16);
  }
  await rests(page, 2);
  await page.waitForTimeout(800);
  await rests(page, 2);
});

test('the start page says how to go on, and a click anywhere does', async ({ page }) => {
  await openScene(page);
  await expect(page.locator('#fuse')).toHaveAccessibleName('Click or scroll to continue…');
  await page.mouse.click(200, 560);
  await rests(page, 2);
});

test('a little scrolling moves the scene, and lets it go again', async ({ page }) => {
  await openScene(page);
  await page.mouse.move(640, 600);
  await page.mouse.wheel(0, 40);
  await expect.poll(async () => (await probe(page)).t, { intervals: [16] }).toBeGreaterThan(0);
  await rests(page, 0);
});

test('the button on the middle page leads to the form, ready to write', async ({ page }) => {
  await openScene(page, '/#work');
  await rests(page, 2);
  await page.locator('#talk').click();
  await page.keyboard.type('Hello');
  await rests(page, 3);
  await expect(page.locator('#msg')).toHaveValue(/Hello$/);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the stops follow each other without a flight', async ({ page }) => {
    await openScene(page);
    await page.locator('#fuse').click();
    await rests(page, 2);
    await expect(page.locator('#h-work')).toBeVisible();
  });
});
