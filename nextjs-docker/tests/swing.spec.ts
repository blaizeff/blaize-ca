import type { Page } from '@playwright/test';
import { expect, openScene, probe, rests, test } from './scene';

const pages = { 0: '#start', 2: '#work', 3: '#contact' } as const;
interface Frame {
  at: number;
  t: number;
  dest: number;
  over: number;
  /** Where a corner of the page is, and whether what is on it can be pressed. */
  x: number;
  y: number;
  hit: boolean;
}

/** Writes down every frame until `stop`, and gives them back. */
async function film(page: Page, selector: string) {
  await page.evaluate((selector) => {
    const site = document.querySelector('#site')!;
    const it = document.querySelector<HTMLElement>(selector)!;
    const frames: Frame[] = [];
    Object.assign(window, { frames });
    const next = () => {
      const seen = {} as Frame;
      site.dispatchEvent(new CustomEvent('em-probe', { detail: seen }));
      const { left: x, top: y } = it.getBoundingClientRect();
      const hit = getComputedStyle(it).pointerEvents !== 'none';
      frames.push({ at: performance.now(), t: seen.t, dest: seen.dest, over: seen.over, x, y, hit });
      requestAnimationFrame(next);
    };
    next();
  }, selector);
  return () => page.evaluate(() => (window as unknown as { frames: Frame[] }).frames);
}

for (const { from, key, to, control } of [
  { from: 0, key: 'ArrowDown', to: 2, control: '#talk' },
  { from: 2, key: 'ArrowDown', to: 3, control: '#send' },
  { from: 3, key: 'ArrowDown', to: 0, control: '#fuse' },
  { from: 3, key: 'ArrowUp', to: 2, control: '#talk' },
  { from: 2, key: 'ArrowUp', to: 0, control: '#fuse' },
] as const) {
  test(`from ${from} to ${to} the camera swings past the stop once and rests there: ${key}`, async ({
    page,
  }) => {
    await openScene(page, from ? `/${pages[from]}` : '/');
    await rests(page, from);
    await page.waitForTimeout(700);
    const frames = await film(page, control);
    await page.keyboard.press(key);
    await rests(page, to);
    await page.waitForTimeout(900);
    const all = await frames();
    const landed = all.findIndex((f, i) => i > 0 && f.t === to && all[i - 1].t !== to);
    const after = all.slice(landed);
    const rest = after.at(-1)!;
    expect(rest.over).toBe(0);

    /* to one side only, out and back */
    const side = key === 'ArrowDown' ? 1 : -1;
    const way = after.map((f) => f.over * side);
    expect(Math.min(...way)).toBeCloseTo(0, 9);
    const furthest = way.indexOf(Math.max(...way));
    expect(way[furthest]).toBeGreaterThan(0.004);
    expect(way.slice(0, furthest + 1)).toEqual(way.slice(0, furthest + 1).toSorted((a, b) => a - b));
    expect(way.slice(furthest)).toEqual(way.slice(furthest).toSorted((a, b) => b - a));

    /* a button that can be hit by now keeps still */
    const still = after.filter((f) => f.hit);
    expect(still.length).toBeGreaterThan(0);
    for (const f of still) expect(Math.hypot(f.x - rest.x, f.y - rest.y)).toBeLessThanOrEqual(3.2);
  });
}

test('a small pull springs back, passes the stop a little and rests', async ({ page }) => {
  await openScene(page, '/#work');
  await rests(page, 2);
  await page.waitForTimeout(700);
  await page.mouse.move(640, 600);
  const frames = await film(page, '#talk');
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(3000);
  const way = (await frames()).map((f) => f.t - 2);
  const pulled = Math.max(...way);
  const past = Math.min(...way);
  expect(pulled).toBeGreaterThan(0.03);
  expect(past).toBeLessThan(-0.001);
  expect(past).toBeGreaterThan(-0.2 * pulled);
  expect(way.at(-1)).toBe(0);
  /* it crosses the stop once */
  const sides = way.map(Math.sign).filter(Boolean);
  expect(sides.filter((side, i) => i && side !== sides[i - 1])).toHaveLength(1);
});

test('a scroll or a key in the middle of the swing takes over without a jump', async ({ page }) => {
  await openScene(page, '/#work');
  await rests(page, 2);
  await page.waitForTimeout(700);
  await page.mouse.move(640, 600);
  const frames = await film(page, '#h-contact');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => {
    const seen = {} as Frame;
    document.querySelector('#site')!.dispatchEvent(new CustomEvent('em-probe', { detail: seen }));
    return seen.t === 3 && seen.over > 0.008;
  });
  await page.mouse.wheel(0, 60);
  await page.waitForTimeout(300);
  const all = await frames();
  const landed = all.findIndex((f) => f.t === 3);
  const moved = all.slice(landed).findIndex((f) => f.t > 3);
  expect(moved).toBeGreaterThan(0);
  expect(moved).toBeLessThan(25);
  /* what is left of the swing is gone soon */
  expect(all.at(-1)!.over).toBe(0);
  for (let i = landed + 1; i < all.length; i++) {
    const seconds = (all[i].at - all[i - 1].at) / 1000;
    expect(Math.hypot(all[i].x - all[i - 1].x, all[i].y - all[i - 1].y)).toBeLessThan(4 + 900 * seconds);
  }
});

test('a button can be pressed while its page still swings', async ({ page }) => {
  await openScene(page, '/#work');
  await rests(page, 2);
  const { x, y, width, height } = (await page.locator('#talk').boundingBox())!;
  await page.locator('#home').click();
  await rests(page, 0);
  await page.waitForTimeout(700);
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => {
    const seen = {} as Frame;
    document.querySelector('#site')!.dispatchEvent(new CustomEvent('em-probe', { detail: seen }));
    return seen.t === 2 && seen.over > 0.006;
  });
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await probe(page)).dest).toBe(3);
  await expect(page.locator('#msg')).toBeFocused();
});

test('nothing swings under someone who writes', async ({ page }) => {
  await openScene(page, '/#work');
  await rests(page, 2);
  await page.waitForTimeout(700);
  const frames = await film(page, '#msg');
  await page.locator('#talk').click();
  await rests(page, 3);
  await page.waitForTimeout(600);
  await expect(page.locator('#msg')).toBeFocused();
  expect((await frames()).every((f) => f.over === 0)).toBe(true);
});

test('the flame of the way home is heard once', async ({ page }) => {
  await openScene(page, '/#contact');
  await rests(page, 3);
  await page.mouse.click(30, 400);
  await expect.poll(async () => (await probe(page)).soundRuns).toBe(true);
  await page.waitForTimeout(1500);
  await page.keyboard.press('ArrowDown');
  await rests(page, 0);
  await page.waitForTimeout(1200);
  expect((await probe(page)).sound.home).toBe(1);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('nothing swings', async ({ page }) => {
    await openScene(page);
    const frames = await film(page, '#talk');
    await page.locator('#fuse').click();
    await rests(page, 2);
    await page.waitForTimeout(600);
    expect((await frames()).every((f) => f.over === 0)).toBe(true);
  });
});
