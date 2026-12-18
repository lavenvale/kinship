import { expect, test } from '@playwright/test';

const timeline = '/#view=timeline&person=tree-proband&scope=all';

test('timeline shares the tree canvas without losing event colors', async ({ page }) => {
  await page.goto('/');
  const plot = page.getByTestId('tree-map');
  const canvas = 'rgb(255, 255, 255)';
  await expect.poll(() => plot.evaluate(node => {
    const layout = (node as HTMLElement & { _fullLayout?: { paper_bgcolor?: string; plot_bgcolor?: string } })._fullLayout;
    return [layout?.paper_bgcolor, layout?.plot_bgcolor];
  })).toEqual(['#ffffff', '#ffffff']);

  await page.goto(timeline);
  const reader = page.getByLabel('Complete family timeline');
  await expect(reader).toHaveCSS('background-color', canvas);
  await expect(reader.locator('.history-year-label').first()).toHaveCSS('background-color', canvas);
  await expect(reader.locator('.history-event[data-event-category="birth"]').first())
    .toHaveCSS('background-color', 'rgb(239, 245, 238)');
});

test('timeline year headers pin, push off, and leave direct links readable', async ({ page }) => {
  await page.goto(timeline);
  const reader = page.getByLabel('Complete family timeline');
  const years = reader.getByRole('heading', { level: 3 });
  const first = years.nth(0);
  const next = years.nth(1);
  await expect(next).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  async function scrollAt(index: number, offset: number) {
    await reader.evaluate((node, args) => {
      const section = node.querySelectorAll('.history-year')[args.index];
      node.scrollTop += section.getBoundingClientRect().top - node.getBoundingClientRect().top + args.offset;
    }, { index, offset });
  }

  const fromTop = (index: number) => reader.evaluate((node, i) =>
    node.querySelectorAll('.history-year-label')[i].getBoundingClientRect().top - node.getBoundingClientRect().top,
  index);

  const height = await first.evaluate(node => node.getBoundingClientRect().height);
  await scrollAt(0, 16);
  await expect.poll(async () => Math.abs(await fromTop(0))).toBeLessThan(2);
  await scrollAt(1, -height / 2);
  await expect.poll(() => fromTop(0)).toBeLessThan(-2);
  await expect.poll(() => fromTop(1)).toBeGreaterThan(2);
  await scrollAt(1, 12);
  await expect.poll(async () => Math.abs(await fromTop(1))).toBeLessThan(2);
  await expect.poll(() => fromTop(0)).toBeLessThan(-height / 2);
  expect(new URL(page.url()).hash).toBe(new URL(timeline, page.url()).hash);

  const event = reader.locator('.history-year').nth(1).locator('.history-event').first();
  const eventHref = await event.locator('.event-permalink').getAttribute('href');
  if (!eventHref) throw new Error('Timeline observation has no direct link');
  await page.goto(new URL(eventHref, page.url()).href);
  await expect(event).toHaveClass(/selected-event/);
  await expect.poll(async () => (await event.boundingBox())!.y - ((await next.boundingBox())!.y + (await next.boundingBox())!.height))
    .toBeGreaterThanOrEqual(-1);

  const yearHref = await next.getByRole('link').getAttribute('href');
  if (!yearHref) throw new Error('Timeline year has no direct link');
  await page.goto(new URL(yearHref, page.url()).href);
  await expect.poll(async () => Math.abs(await fromTop(1))).toBeLessThan(2);
});
