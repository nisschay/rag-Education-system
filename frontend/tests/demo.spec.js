import { expect, test } from '@playwright/test';

// The demo needs no API, so any request to one is a bug.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    throw new Error(`The demo called ${route.request().url()}`);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page.getByRole('heading', { name: 'Courses' })).toBeVisible();
});

test('answers cite passages that can be opened', async ({ page }) => {
  await page.getByRole('link', { name: 'Linear Algebra' }).click();
  await page.getByRole('button', { name: 'How do I find the eigenvalues of a matrix?' }).click();

  await page.getByRole('button', { name: /^Source 1:/ }).first().click();

  const source = page.getByRole('dialog');
  await expect(source.getByRole('heading')).toHaveText('Lecture 8 - Eigenvalues.pdf');
  await expect(source).toContainText('characteristic equation');
  await expect(page.locator('.katex').first()).toBeAttached();
});

test('other questions search the sample files', async ({ page }) => {
  await page.goto('/courses/1');
  const question = page.getByLabel('Your question');

  await question.fill('What does a stop codon do?');
  await question.press('Enter');
  await expect(page.getByText('The demo has no AI model')).toBeVisible();
  await expect(page.getByText(/UAA, UAG or UGA/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Sources' })).toBeVisible();

  await question.fill('Who won the football?');
  await question.press('Enter');
  await expect(page.getByText('Nothing in the sample files matches')).toBeVisible();
});

test('the chat survives a reload and can be cleared', async ({ page }) => {
  await page.goto('/courses/1');
  await page.getByRole('button', { name: 'Why do cells need oxygen?' }).click();
  await expect(page.getByRole('list', { name: 'Sources' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('list', { name: 'Sources' })).toBeVisible();

  await page.getByRole('button', { name: 'Clear chat' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear chat' }).click();
  await expect(page.getByRole('heading', { name: 'Ask about your files' })).toBeVisible();
});

test('a tab from before a deploy reloads instead of going blank', async ({ page }) => {
  await page.goto('/courses');
  const script = '**/assets/Course-*.js';
  await page.route(script, (route) => route.fulfill({ status: 404 }));
  const reloaded = page.waitForRequest((request) => request.isNavigationRequest());

  await page.getByRole('link', { name: 'Cell Biology' }).click();

  await reloaded;
  await page.unroute(script);
  await expect(page.getByRole('heading', { name: 'Ask about your files' })).toBeVisible();
});

test('no page is wider than the screen', async ({ page }) => {
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);

  await page.goto('/courses/1');
  await page.getByRole('button', { name: 'Where does most of the ATP come from?' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Exit demo' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
});
