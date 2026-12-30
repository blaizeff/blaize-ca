import type { Page } from '@playwright/test';
import { expect, openScene, rests, test } from './scene';

/* What scene/probe.js tells about the deep. The places are worked out here as the shader does it, see
   scene/drawing/stars.js. */
interface Sky {
  a: number[];
  r: number[];
  n: number;
  uFoe: number[];
  uPar: number[];
  uF: number;
  uS: number;
  uAsp: number;
  uCalm: number;
  uKept: number;
  uMany: number;
  uPast: number;
}
interface Frame extends Omit<Sky, 'a' | 'r'> {
  t: number;
  dest: number;
  over: number;
  clock: number;
  night: { uGo: number; uTail: number; uBack: number; n: number };
}

/* a picture is taken here, and WebKit puts a style sheet into the page for that */
test.use({ bypassCSP: true });

const DEPTH = 130;
const width = 1280;
const height = 720;

const all = (page: Page) =>
  page.evaluate(() => {
    const d = {} as { deep: Sky };
    document.querySelector('#site')!.dispatchEvent(new CustomEvent('em-probe', { detail: d }));
    return { a: [...d.deep.a], r: [...d.deep.r] };
  });

/** Writes down how the sky is in every frame, and gives it back. */
async function film(page: Page) {
  await page.evaluate(() => {
    const frames: Frame[] = [];
    Object.assign(window, { frames });
    const next = () => {
      const d = {} as Frame & { deep: Sky };
      document.querySelector('#site')!.dispatchEvent(new CustomEvent('em-probe', { detail: d }));
      const { t, dest, over, clock, night } = d;
      const { uGo, uTail, uBack, n } = night;
      const sky: Partial<Sky> = { ...d.deep };
      delete sky.a;
      delete sky.r;
      frames.push({ ...(sky as Sky), t, dest, over, clock, night: { uGo, uTail, uBack, n } });
      requestAnimationFrame(next);
    };
    next();
  });
  return () => page.evaluate(() => (window as unknown as { frames: Frame[] }).frames);
}

/** Where star i is: x, y and how far ahead. */
function place(f: Omit<Sky, 'a' | 'r'>, { a, r }: { a: number[]; r: number[] }, i: number) {
  const z = ((((a[i * 4 + 2] - f.uS) % DEPTH) + DEPTH) % DEPTH) / f.uPast;
  const near = Math.max(z, 0.35);
  /* only the stars of the wide field have a size for rest, and are drawn together in a narrow window */
  const wide = r[i * 3] > 0 ? f.uAsp : 1;
  return {
    x: f.uFoe[0] + (a[i * 4] * wide * f.uF) / near + (f.uPar[0] * 9) / (near + 5),
    y: f.uFoe[1] - (a[i * 4 + 1] * f.uF) / near + (f.uPar[1] * 9) / (near + 5),
    z,
  };
}
const inside = ({ x, y }: { x: number; y: number }) => x > 0 && x < width && y > 0 && y < height;

for (const { name, from, to, late, go } of [
  {
    name: 'start to middle page',
    from: 0,
    to: 2,
    late: 1.5,
    go: (page: Page) => page.keyboard.press('ArrowDown'),
  },
  {
    name: 'middle page to form',
    from: 2,
    to: 3,
    late: 2.2,
    go: (page: Page) => page.keyboard.press('ArrowDown'),
  },
  {
    name: 'start straight to form',
    from: 0,
    to: 3,
    late: 2.45,
    go: (page: Page) => page.locator('#cta').click(),
  },
] as const) {
  test(`the stars that fly past are the stars behind the page: ${name}`, async ({ page }) => {
    await openScene(page, from ? '/#work' : '/');
    await rests(page, from);
    await page.waitForTimeout(700);
    const stars = await all(page);
    const film_ = await film(page);
    await go(page);
    await rests(page, to);
    await page.waitForTimeout(3200);
    const frames = await film_();
    const first = frames.findIndex((f) => f.t > late);
    const landing = frames.slice(first);
    const rest = landing.at(-1)!;
    expect(rest.over).toBe(0);
    expect(rest.uCalm).toBe(1);

    /* as many as in flight, and the way on never jumps */
    expect(new Set(landing.map((f) => `${f.n} ${f.uKept} ${f.uMany} ${f.uFoe}`)).size).toBe(1);
    for (let i = 1; i < landing.length; i++) {
      const seconds = landing[i].clock - landing[i - 1].clock;
      expect(Math.abs(landing[i].uS - landing[i - 1].uS)).toBeLessThan(0.05 + 60 * seconds);
      /* and none of them suddenly loses its light: it takes them more than 1.5 seconds */
      expect(Math.abs(landing[i].uCalm - landing[i - 1].uCalm)).toBeLessThan(0.01 + 2 * seconds);
    }
    const landed = landing.find((f) => f.t === to)!;
    const calm = landing.find((f) => f.uCalm > 0.99)!;
    expect(calm.clock - landed.clock).toBeGreaterThan(1.5);

    /* each star in the window is there at rest as well, or has left over the edge or past the eye */
    let stayed = 0;
    let lost = 0;
    for (let i = 0; i < stars.a.length / 4; i++) {
      const was = place(landing[0], stars, i);
      if (!inside(was) || was.z < 3.2 || was.z > 110) continue;
      if (inside(place(rest, stars, i))) {
        stayed++;
        continue;
      }
      const left = landing.findIndex((f) => !inside(place(f, stars, i)));
      const { x, y, z } = place(landing[Math.max(0, left - 1)], stars, i);
      const toEdge = Math.min(x, y, width - x, height - y);
      if (z > 3.2 && toEdge > 200) lost++;
    }
    expect(stayed).toBeGreaterThan(600);
    expect(lost).toBe(0);

    /* and the picture shows them: in the open, where a bright one is said to be, there is light. The sky drifts a
       little while the picture is taken. */
    const picture = (await page.screenshot()).toString('base64');
    const now = (await film_()).at(-1)!;
    const open: number[][] = [];
    for (let i = 0; i < stars.a.length / 4; i++) {
      /* where the picture holds it up, it draws fewer: see stepCrowd() */
      if (i > now.uMany - 200 || stars.r[i * 3] < 0.95 || stars.r[i * 3 + 2] > rest.uKept - 0.05) continue;
      const { x, y, z } = place(rest, stars, i);
      const after = place(now, stars, i);
      if (!inside({ x, y }) || !inside(after) || z < 4 || z > 80) continue;
      if (x < 90 || y > 620 || (x > 1190 && y > 90))
        open.push([Math.min(x, after.x), Math.min(y, after.y), Math.max(x, after.x), Math.max(y, after.y)]);
    }
    expect(open.length).toBeGreaterThan(0);
    const light = await page.evaluate(
      async ([picture, open]) => {
        const image = new Image();
        image.src = `data:image/png;base64,${picture}`;
        await image.decode();
        const sheet = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        sheet.drawImage(image, 0, 0);
        return open.map(([x0, y0, x1, y1]) => {
          const [x, y] = [Math.floor(x0) - 2, Math.floor(y0) - 2];
          const { data } = sheet.getImageData(x, y, Math.ceil(x1) + 3 - x, Math.ceil(y1) + 3 - y);
          return Math.max(...data.filter((_, k) => k % 4 === 1));
        });
      },
      [picture, open] as const,
    );
    for (const green of light) expect(green).toBeGreaterThan(60);
  });
}

test('on the way home the stars of the start are there from far off and settle in their places', async ({
  page,
}) => {
  await openScene(page, '/#contact');
  await rests(page, 3);
  await page.waitForTimeout(700);
  const stars = await all(page);
  const film_ = await film(page);
  await page.keyboard.press('ArrowDown');
  await rests(page, 0);
  await page.waitForTimeout(1500);
  const frames = await film_();
  const landed = frames.findIndex((f) => f.t === 0);
  /* those of the deep have all gone by when it lands, and were never cut off */
  const last = frames[landed - 1];
  for (let i = 0; i < stars.a.length / 4; i++) {
    const at = place(last, stars, i);
    expect(!inside(at) || at.z < 3.2).toBe(true);
  }
  /* those of the start have not begun to go, and are points */
  const { uGo, uTail, uBack } = frames.at(-1)!.night;
  expect(uGo).toBe(0);
  expect(uTail).toBeLessThan(0.0005);
  expect(uBack).toBeLessThan(0.01);
});
