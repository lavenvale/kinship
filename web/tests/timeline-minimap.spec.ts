import { expect, test } from '@playwright/test';

test('the timeline minimap follows scrolling, pointer navigation, filters and resizing', async ({ page, hasTouch }) => {
  await page.goto('/#view=timeline');
  const reader = page.locator('.history-reader');
  const minimap = page.getByRole('slider', { name: 'Timeline scroll position' });
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();
  const marks = minimap.locator('[data-minimap-card] > rect');
  const thumb = minimap.locator('.timeline-minimap-window');
  await expect(minimap).toBeVisible();
  await expect(minimap).toHaveAttribute('aria-disabled', 'false');
  await expect.poll(() => marks.count()).toBeGreaterThan(0);
  const positions = () => minimap.locator('[data-minimap-year]').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('data-minimap-year')));
  const initialYears = await positions();
  const initialColors = await marks.evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('fill')))]);
  const readerColors = await reader.locator('.history-event').evaluateAll(nodes =>
    [...new Set(nodes.map(node => getComputedStyle(node).backgroundColor))]);
  expect(initialColors.every(color => color !== null && readerColors.includes(color))).toBe(true);
  const columns = () => marks.evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('x')))]);
  if (hasTouch) expect(await columns()).toHaveLength(1);
  else {
    // Advance past the first years if the visible slice starts with single-event groups.
    await reader.evaluate(node => { node.scrollTop = node.clientHeight; });
    await expect.poll(async () => (await columns()).length).toBe(2);
  }

  const progress = () => reader.evaluate(node => node.scrollTop / Math.max(1, node.scrollHeight - node.clientHeight));
  await reader.evaluate(node => { node.scrollTop = (node.scrollHeight - node.clientHeight) * .35; });
  await expect(minimap).toHaveAttribute('aria-valuenow', '35');
  await expect.poll(positions).not.toEqual(initialYears);

  await minimap.scrollIntoViewIfNeeded();
  const rail = (await minimap.boundingBox())!;
  const frame = (await thumb.boundingBox())!;
  if (hasTouch) {
    await page.touchscreen.tap(rail.x + rail.width / 2, rail.y + rail.height * .72);
    await expect.poll(progress).toBeGreaterThan(.58);
    const touchThumb = (await thumb.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const x = touchThumb.x + touchThumb.width / 2;
    const y = touchThumb.y + touchThumb.height / 2;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: rail.y + rail.height * .86 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.detach();
  } else {
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
    await page.mouse.down();
    await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height * .72, { steps: 5 });
    await page.mouse.up();
  }
  await expect.poll(progress).toBeGreaterThan(hasTouch ? .72 : .58);
  await minimap.press('End');
  await expect(minimap).toHaveAttribute('aria-valuenow', '100');
  await expect.poll(progress).toBeGreaterThan(.99);
  await minimap.press('Home');
  await expect(minimap).toHaveAttribute('aria-valuenow', '0');

  if (hasTouch) await minimap.press('Escape');
  const branch = page.getByRole('combobox', { name: 'Timeline family branch' });
  const selected = await branch.locator('option:not(:disabled):not([value=""])').first().getAttribute('value');
  await branch.selectOption(selected!);
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();
  const filteredYears = await reader.locator('.history-year').evaluateAll(nodes =>
    nodes.map(node => node.id.replace('year-group-', '')));
  await expect.poll(async () => {
    const years = await positions();
    return years.length > 0 && years.every(year => year !== null && filteredYears.includes(year));
  }).toBe(true);

  const width = page.viewportSize()!.width;
  const height = page.viewportSize()!.height;
  await page.setViewportSize({ width, height: height + 100 });
  await minimap.press('End');
  await expect.poll(progress).toBeGreaterThan(.99);
  await expect(minimap).toHaveAttribute('aria-valuenow', '100');
});

test('there is no active minimap viewport when search filters out all timeline cards', async ({ page, hasTouch }) => {
  await page.goto('/#view=timeline&q=zzzzzz-no-record-matches');
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();
  const minimap = page.getByRole('region', { name: 'Timeline minimap' });
  await expect(minimap.getByText('No observations to map.')).toBeVisible();
  await expect(minimap.getByRole('slider')).toBeDisabled();
  await expect(minimap.locator('.timeline-minimap-window')).toHaveCount(0);
});

test('the minimap fills the remaining right tray and grows with the viewport', async ({ page, hasTouch }) => {
  await page.goto('/#view=timeline');
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();

  const map = page.getByRole('region', { name: 'Timeline minimap' });
  await expect(map.getByRole('slider')).toBeEnabled();
  const bottomGap = () => map.evaluate(element => {
    const tray = element.parentElement!;
    return tray.getBoundingClientRect().bottom - Number.parseFloat(getComputedStyle(tray).paddingBottom)
      - element.getBoundingClientRect().bottom;
  });
  await expect.poll(async () => Math.abs(await bottomGap())).toBeLessThan(2);
  const railHeight = async () => (await map.getByRole('slider').boundingBox())!.height;
  const original = await railHeight();
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: viewport.width, height: viewport.height + 160 });
  await expect.poll(railHeight).toBeGreaterThan(original + 80);
  await expect.poll(async () => Math.abs(await bottomGap())).toBeLessThan(2);
});

test('minimap cards show the same names and category icons as the filtered timeline', async ({ page, hasTouch }) => {
  await page.goto('/#view=timeline');
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();
  const slider = page.getByRole('slider', { name: 'Timeline scroll position' });
  const labels = slider.locator('.timeline-minimap-card-label');
  await expect.poll(() => labels.count()).toBeGreaterThan(0);
  await expect.poll(() => labels.evaluateAll(nodes => nodes.every(node => {
    const card = node.closest('[data-minimap-card]');
    const event = document.getElementById(card?.getAttribute('data-minimap-event') ?? '');
    const header = event?.querySelector('article > h4 a');
    const originalIcon = event?.querySelector('.timeline-category-label svg');
    const icon = node.querySelector('svg');
    return !!header?.textContent && node.textContent === header.textContent.trim()
      && card?.getAttribute('data-minimap-category') === event?.getAttribute('data-event-category')
      && !!icon && !!originalIcon && icon.getAttribute('class') === originalIcon.getAttribute('class')
      && !!node.closest('foreignObject') && getComputedStyle(node.querySelector('span')!).textOverflow === 'ellipsis';
  }))).toBe(true);

  const type = await labels.first().evaluate(node => node.closest('[data-minimap-card]')!.getAttribute('data-minimap-category'));
  expect(type).toBeTruthy();
  if (hasTouch) await slider.press('Escape');
  // Exercise the actual filter controls rather than leaving labels from the previous render.
  const filters = page.locator('.timeline-category-filter');
  await filters.locator('summary').click();
  const checkbox = filters.locator('label').filter({ has: page.locator(`[data-event-category="${type}"]`) }).locator('input');
  await checkbox.uncheck();
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();
  await expect(page.locator(`.history-event[data-event-category="${type}"]`)).toHaveCount(0);
  await expect(slider.locator(`[data-minimap-category="${type}"]`)).toHaveCount(0);
});

test('the minimap displays the current year and updates it while scrolling', async ({ page, hasTouch }) => {
  await page.goto('/#view=timeline');
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();
  const reader = page.getByLabel('Complete family timeline');
  const slider = page.getByRole('slider', { name: 'Timeline scroll position' });
  await expect(slider).toBeEnabled();
  const badge = slider.locator('[data-active-minimap-year] text');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveCSS('font-size', '13px');
  await expect(slider.locator('.timeline-minimap-card-label').first()).toHaveCSS('font-size', '12px');
  await expect(badge).toHaveText(await reader.locator('.history-year-label a').first().innerText());

  const later = await reader.evaluate(node => {
    const year = node.querySelectorAll('.history-year')[6];
    node.scrollTop += year.getBoundingClientRect().top - node.getBoundingClientRect().top + 2;
    return year.querySelector('.history-year-label a')!.textContent!.trim();
  });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText(later);
});
