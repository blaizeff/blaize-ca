import { expect, openScene, rests, test } from './scene';

for (const width of [320, 390]) {
  test(`nothing is wider than a window of ${width} pixels, and everything is large enough to touch`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 664 });
    await openScene(page, '/fr#contact');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(wide).toBe(false);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.act a, .act button, .nav a, .tools button')]
        .filter((el) => el.offsetWidth)
        .filter((el) => {
          const { width, height } = el.getBoundingClientRect();
          return width < 44 || height < (el.closest('.tools') ? 44 : 48);
        })
        .map((el) => el.outerHTML.slice(0, 80)),
    );
    expect(small).toEqual([]);
  });
}

for (const width of [320, 390]) {
  for (const address of ['/#contact', '/fr#contact']) {
    test(`the answer stays under Send and moves nothing: ${address}, ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 664 });
      await page.route('**/api/message', (route) => route.fulfill({ json: { sent: false } }));
      await openScene(page, address);
      await rests(page, 3);
      await page.locator('#msg').fill('Hello');
      await page.locator('#from').fill('name@example.com');

      /* inside the page, which may have scrolled */
      const boxes = () =>
        page.evaluate(() => {
          const list = document.querySelector('#contact')!;
          const boxOf = (selector: string) => {
            const { left, right, top, height } = document.querySelector(selector)!.getBoundingClientRect();
            return { left, right, top: Math.round(top + list.scrollTop), height };
          };
          return {
            form: boxOf('#msg'),
            send: boxOf('#send'),
            below: ['#addr', '#book', '#links'].map(boxOf),
          };
        });
      const before = await boxes();
      await page.locator('#send').click();
      const link = page.locator('#note a');
      await expect(link).toBeVisible();
      const after = await boxes();
      expect(after).toEqual(before);

      const line = (await page.locator('#note span').boundingBox())!;
      const touch = (await link.boundingBox())!;
      const send = (await page.locator('#send').boundingBox())!;
      const next = (await page.locator('#addr').boundingBox())!;
      for (const { x, width: wide } of [line, touch]) {
        expect(x).toBe(before.form.left);
        expect(x + wide).toBeLessThanOrEqual(before.form.right);
      }
      expect(line.y).toBeGreaterThan(send.y + send.height);
      expect(touch.height).toBeGreaterThanOrEqual(44);
      expect(touch.y + touch.height).toBeLessThanOrEqual(next.y);
    });
  }
}

for (const width of [320, 390, 439, 440, 559, 560]) {
  test(`the nav and the two icons stand in one row, and share no pixel: ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    await openScene(page);
    const pill = (await page.locator('#pill').boundingBox())!;
    const text = (await page.locator('#mode').boundingBox())!;
    const sound = (await page.locator('#snd').boundingBox())!;
    expect(pill.x).toBeGreaterThanOrEqual(8);
    expect(pill.x + pill.width).toBeLessThan(text.x);
    expect(text.x + text.width).toBeLessThanOrEqual(sound.x);
    expect(sound.x + sound.width).toBeLessThanOrEqual(width);
    for (const { y, height } of [text, sound])
      expect(y + height / 2).toBeCloseTo(pill.y + pill.height / 2, 0);

    /* only the other language is offered where there is no room for both */
    const offered = page.locator('.lg:visible');
    await expect(offered).toHaveText(width < 440 ? ['FR'] : ['EN', 'FR']);
    await page.locator('.lg[data-lg=fr]').press('Enter');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(offered).toHaveText(width < 440 ? ['EN'] : ['EN', 'FR']);
    await expect(page.locator(`.lg[data-lg=${width < 440 ? 'en' : 'fr'}]`)).toBeFocused();
  });
}

for (const address of ['/#contact', '/fr#contact']) {
  test(`the form and every other way fit a window of 360 by 640: ${address}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await openScene(page, address);
    await rests(page, 3);
    const { hidden, small } = await page.evaluate(() => {
      const list = document.querySelector('#contact')!;
      return {
        hidden: list.scrollHeight - list.clientHeight,
        small: [...document.querySelectorAll<HTMLElement>('#contact a, #contact button')]
          .filter((el) => el.offsetWidth && el.getBoundingClientRect().height < 44)
          .map((el) => el.id || el.textContent),
      };
    });
    expect(hidden).toBe(0);
    expect(small).toEqual([]);
  });
}

test('a finger is told to tap or swipe, and a tap anywhere goes on', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'a mouse is told something else: see flight.spec.ts');
  await openScene(page);
  await expect(page.locator('#fuse')).toHaveAccessibleName('Tap or swipe up to continue…');
  await page.touchscreen.tap(60, 560);
  await rests(page, 2);
});
