import type { Page } from '@playwright/test';
import { expect, openScene, probe, rests, test } from './scene';

const address = ['#addr', '#copy'];
/* what the ember loses on its way past */
const FEW = 8;

/* The page keeps what it copies, instead of the real clipboard. */
async function openForm(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copied = text;
        },
      },
    });
  });
  await openScene(page, '/#contact');
  await rests(page, 3);
}

/* How many sparks are no further from these things than they can fly. The ember has some of its own elsewhere. */
async function sparksAround(page: Page, selectors: string[]) {
  const { sparks } = await probe(page);
  return page.evaluate(
    ([points, names]) => {
      const boxes = names.map((name) => document.querySelector(name)!.getBoundingClientRect());
      const left = Math.min(...boxes.map((box) => box.left)) - 90;
      const right = Math.max(...boxes.map((box) => box.right)) + 90;
      const top = Math.min(...boxes.map((box) => box.top)) - 90;
      const bottom = Math.max(...boxes.map((box) => box.bottom)) + 90;
      return points.filter(([x, y]) => x > left && x < right && y > top && y < bottom).length;
    },
    [sparks, selectors] as const,
  );
}

async function copyAddress(page: Page) {
  await page.locator('#copy').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-copied', 'me@blaize.ca');
}

test('copying the address throws a few sparks, and they are soon gone', async ({ page }) => {
  await openForm(page);
  expect(await sparksAround(page, address)).toBeLessThan(FEW);
  await copyAddress(page);
  expect(await sparksAround(page, address)).toBeGreaterThanOrEqual(12);
  await expect(page.locator('#copy .b')).toBeVisible();
  await expect(page.locator('#live')).toHaveText('Address copied');
  await expect.poll(() => sparksAround(page, address), { timeout: 2000 }).toBeLessThan(FEW);
});

const four = ['#addr', '#book', '#links li:nth-child(1) a', '#links li:nth-child(2) a'];

/* the ember has come to the form and stands still, and nothing is in the air */
async function emberRests(page: Page) {
  await expect.poll(async () => (await probe(page)).landed3).toBe(2);
  await expect
    .poll(async () => {
      const [x, y] = (await probe(page)).em;
      await page.waitForTimeout(200);
      const [toX, toY] = (await probe(page)).em;
      return Math.hypot(toX - x, toY - y) + (await probe(page)).sparks.length;
    })
    .toBeLessThan(0.5);
}

/* what a link looks like once the change has run its course */
async function look(page: Page, link: string) {
  await page.waitForTimeout(300);
  return page.locator(link).evaluate((el) => {
    const icon = getComputedStyle(el.querySelector('.ic')!);
    const words = getComputedStyle(el.querySelector('span')!);
    return {
      icon: icon.color,
      words: words.color,
      line: `${words.textDecorationLine} ${words.textDecorationThickness} ${words.textDecorationColor}`,
      time: `${getComputedStyle(el).transitionDuration} ${words.transitionDuration}`,
    };
  });
}

test('all four links answer the pointer and the keyboard alike, and with nothing else', async ({ page }) => {
  await openForm(page);
  await page.mouse.move(640, 700);
  const ember = async () => (await probe(page)).em;
  await emberRests(page);
  let before = await ember();

  const first = await look(page, four[0]);
  await page.hover(four[0]);
  const hovered = await look(page, four[0]);
  expect(hovered.line).not.toBe(first.line);
  for (const link of four) {
    await page.hover(link);
    expect(await look(page, link)).toEqual(hovered);
    expect((await probe(page)).sparks).toHaveLength(0);
  }
  expect(Math.hypot((await ember())[0] - before[0], (await ember())[1] - before[1])).toBeLessThan(4);

  /* a field lights its line, and the ember moves there: that is not what is looked at */
  await page.mouse.move(640, 700);
  await page.locator('#from').focus();
  await page.keyboard.press('Tab');
  await emberRests(page);
  before = await ember();
  for (const link of four) {
    await page.locator(link).focus();
    expect(await look(page, link)).toEqual(hovered);
    await expect(page.locator(link)).toHaveCSS('outline-style', 'solid');
    expect((await probe(page)).sparks).toHaveLength(0);
  }
  const after = await ember();
  expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(4);
});

test('GitHub and LinkedIn throw sparks when they are pressed, and no link is heard', async ({ page }) => {
  await openForm(page);
  /* nothing opens: the page is what is looked at */
  await page.evaluate(() =>
    addEventListener('click', (e) => (e.target as Element).closest('a') && e.preventDefault()),
  );
  await page.mouse.click(640, 700);
  await expect.poll(async () => (await probe(page)).soundRuns).toBe(true);
  const { sound } = await probe(page);
  for (const link of four) {
    await page.mouse.move(640, 700);
    await expect.poll(() => sparksAround(page, [link])).toBeLessThan(FEW);
    await page.click(link);
    const sparks = await sparksAround(page, [link]);
    if (link.startsWith('#links')) expect(sparks).toBeGreaterThanOrEqual(12);
    else expect(sparks).toBeLessThan(FEW);
  }
  await page.locator('#msg').click();
  await page.keyboard.type('Hello');
  await page.locator('#from').click();
  await emberRests(page);
  expect((await probe(page)).sound).toEqual(sound);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('there is only the check mark', async ({ page }) => {
    await openForm(page);
    await copyAddress(page);
    await expect(page.locator('#copy .b')).toBeVisible();
    await page.getByRole('link', { name: 'GitHub' }).dispatchEvent('pointerdown', { button: 0 });
    expect((await probe(page)).sparks.length).toBe(0);
  });
});
