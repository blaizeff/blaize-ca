import { expect, openScene, rests, test } from './scene';

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const { address, lang, title, statement, send } of [
    {
      address: '/',
      lang: 'en',
      title: 'Blaize, Senior Full Stack Developer in Montreal',
      statement: 'I design and build web applications.',
      send: 'Send',
    },
    {
      address: '/fr',
      lang: 'fr',
      title: 'Blaize, Développeur full stack senior à Montréal',
      statement: 'Je conçois et développe des applications web.',
      send: 'Envoyer',
    },
  ]) {
    test(`${address} is complete in its language`, async ({ page }) => {
      await page.goto(address);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page).toHaveTitle(title);
      await expect(page.getByRole('heading', { name: statement })).toBeVisible();
      await expect(page.getByRole('link', { name: 'me@blaize.ca' })).toHaveAttribute(
        'href',
        'mailto:me@blaize.ca',
      );
      await expect(page.getByRole('button', { name: send })).toBeVisible();
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
        'href',
        new RegExp(`ca${address === '/' ? '/?' : address}$`),
      );
      await expect(page.locator('link[hreflang]')).toHaveCount(3);
    });
  }

  test('the form answers the truth on a page of its own', async ({ page }) => {
    await page.goto('/');
    await page.locator('#msg').fill('Hello <there>');
    await page.locator('#from').fill('name@example.com');
    /* a browser reports the answer 502 on its console, which is right */
    const answer = await page.request.post('/api/message', {
      form: { message: 'Hello <there>', email: 'name@example.com', language: 'en' },
    });
    expect(answer.status()).toBe(502);
    const html = await answer.text();
    expect(html).toContain('Message not sent.');
    expect(html).toContain('Hello &#60;there&#62;');
  });
});

test('old addresses lead to the right place', async ({ page }) => {
  for (const [from, to] of [
    ['/about', '/#work'],
    ['/projects', '/#work'],
    ['/contact', '/#contact'],
  ]) {
    const answer = await page.request.get(from, { maxRedirects: 0 });
    expect(answer.status()).toBe(308);
    expect(answer.headers().location).toBe(to);
  }
  await openScene(page, '/contact');
  await rests(page, 3);
});

test('the language changes in place, with its address, and Back changes it again', async ({ page }) => {
  await openScene(page);
  let loads = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) loads++;
  });
  await page.locator('[data-lg=fr]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page).toHaveTitle(/Développeur/);
  await page.goBack();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#send span')).toHaveText('Send');
  expect(loads).toBe(0);

  /* and Back is right as well once the page has been loaded anew in between */
  await page.locator('[data-lg=fr]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.reload();
  await expect(page.locator('#site')).toHaveClass(/\bon\b/);
  await page.goBack();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#h-work')).toContainText('I design');
});

test('the text version has everything, and leads back to the scene', async ({ page }) => {
  await openScene(page);
  await expect(page.locator('#mode')).toHaveAccessibleName('Text version');
  await page.locator('#mode').click();
  await expect(page.locator('#site')).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#h-work')).toBeVisible();
  await expect(page.locator('#send')).toBeVisible();
  await expect(page.locator('#place')).toBeVisible();
  await expect(page.locator('#snd')).toBeHidden();
  await expect(page.locator('#mode')).toHaveAccessibleName('3D version');
  await page.locator('#mode').click();
  await expect(page.locator('#site')).toHaveClass(/\bon\b/);
});

test('an icon says in a tooltip what it does, inside the window, and Escape puts that away', async ({
  page,
}) => {
  await openScene(page, '/fr');
  const tip = (id: string) =>
    page.locator(id).evaluate((button) => {
      const { opacity, visibility, content, width, right } = getComputedStyle(button, '::after');
      return {
        shown: visibility === 'visible' && +opacity > 0.9,
        content,
        /* how far it stands from the edge of the window */
        room: innerWidth - button.getBoundingClientRect().right + parseFloat(right),
        left: button.getBoundingClientRect().right - parseFloat(width),
      };
    });
  const shown = (id: string) => expect.poll(async () => (await tip(id)).shown);
  await shown('#snd').toBe(false);
  await page.locator('#snd').hover();
  await shown('#snd').toBe(true);
  expect((await tip('#snd')).content).toBe('"Couper le son"');
  expect((await tip('#snd')).room).toBeGreaterThanOrEqual(0);
  expect((await tip('#snd')).left).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await shown('#snd').toBe(false);

  await page.locator('#mode').hover();
  await shown('#mode').toBe(true);
  await page.mouse.move(300, 400);
  await shown('#mode').toBe(false);

  /* with the keyboard too, and Escape leaves the focus where it is */
  await page.locator('#cta').focus();
  await page.keyboard.press(
    process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab',
  );
  await expect(page.locator('#mode')).toBeFocused();
  await shown('#mode').toBe(true);
  await page.keyboard.press('Escape');
  await shown('#mode').toBe(false);
  await expect(page.locator('#mode')).toBeFocused();
});

test('without WebGL there is the text version, and the scene is not even loaded', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  const scripts: Promise<string>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.text());
  });
  await page.goto('/#contact');
  await expect(page.locator('#site')).not.toHaveClass(/\bon\b|\bboot\b/);
  await expect(page.locator('#h-contact')).toBeInViewport();
  await expect(page.locator('#mode')).toBeHidden();
  await page.waitForLoadState('networkidle');
  const texts = await Promise.all(scripts);
  expect(texts.length).toBeGreaterThan(0);
  expect(texts.filter((text) => text.includes('WebGLRenderer'))).toEqual([]);
});
