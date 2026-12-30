import type { Page } from '@playwright/test';
import { expect, openScene, rests, test } from './scene';

const answerWith = (page: Page, sent: boolean) =>
  page.route('**/api/message', (route) => route.fulfill({ json: { sent } }));

test.beforeEach(async ({ page }) => {
  await openScene(page, '/#contact');
  await rests(page, 3);
});

test('it says what is missing', async ({ page }) => {
  await page.locator('#send').click();
  await expect(page.locator('#e-msg')).toHaveText('Enter a message.');
  await expect(page.locator('#msg')).toBeFocused();
  await page.locator('#msg').fill('Hello');
  await page.locator('#send').click();
  await expect(page.locator('#e-from')).toHaveText('Enter an email address, like name@example.com.');
});

test('both fields show an example in the language of the page, on one line', async ({ page }) => {
  const message = page.locator('#msg');
  const height = await message.evaluate((el) => el.clientHeight);
  await expect(message).toHaveAttribute('placeholder', 'Hi Blaize, I’m working on…');
  await expect(page.locator('#from')).toHaveAttribute('placeholder', 'name@example.com');
  await page.locator('.lg[data-lg=fr]').click();
  await expect(message).toHaveAttribute('placeholder', 'Bonjour Blaize, je travaille sur…');
  await expect(page.locator('#from')).toHaveAttribute('placeholder', 'nom@exemple.com');
  expect(await message.evaluate((el) => el.clientHeight)).toBe(height);
});

test('a message that was sent is gone from the form', async ({ page }) => {
  await answerWith(page, true);
  await page.locator('#msg').fill('Hello');
  await page.locator('#from').fill('name@example.com');
  const request = page.waitForRequest('**/api/message');
  await page.locator('#send').click();
  expect((await request).postDataJSON()).toMatchObject({
    message: 'Hello',
    email: 'name@example.com',
    language: 'en',
    'leave-empty': '',
  });
  await expect(page.locator('#note')).toHaveText('Message sent.');
  await expect(page.locator('#msg')).toHaveValue('');
});

test('a message that was not sent stays, and can go by mail', async ({ page }) => {
  await answerWith(page, false);
  await page.locator('#msg').fill('Hello\nyou & me');
  await page.locator('#from').fill('name@example.com');
  await page.locator('#send').click();
  await expect(page.locator('#note')).toContainText('Message not sent.');
  await expect(page.locator('#msg')).toHaveValue('Hello\nyou & me');
  await expect(page.locator('#note a')).toHaveAttribute(
    'href',
    'mailto:me@blaize.ca?body=Hello%0D%0Ayou%20%26%20me',
  );
});

test('nobody is told that a message was sent when the hidden field stopped it', async ({ page }) => {
  const response = await page.request.post('/api/message', {
    data: { message: 'Hello', email: 'name@example.com', language: 'en', 'leave-empty': 'filled in' },
  });
  expect(response.ok()).toBe(false);
  expect(await response.json()).toMatchObject({ sent: false });
});

test('a reload keeps the draft and the place', async ({ page }) => {
  await page.locator('#msg').fill('Half a thought');
  await page.reload();
  await expect(page.locator('#msg')).toHaveValue('Half a thought');
  await rests(page, 3);
});
