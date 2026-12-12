import { expect, test } from '@playwright/test';

test('tree locality is shareable and dims nonmatches without removing connecting context', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all&details=0');
  const plot = page.getByTestId('tree-map');
  const plotted = plot.locator('.scatterlayer .point');
  await expect.poll(() => plotted.count()).toBeGreaterThan(100);
  const nodeCount = await plotted.count();
  const paths = plot.locator('.scatterlayer .js-line');
  const edgeCount = await paths.count();
  expect(edgeCount).toBeGreaterThan(0);
  await page.getByRole('combobox', { name: 'Color by' }).selectOption('death');
  await page.getByRole('combobox', { name: 'Tree locality' }).selectOption('lockport');
  await expect(page).toHaveURL(/locality-by=death&locality=lockport/);
  await expect(plot.locator('.scatterlayer .point[style*="206, 199, 209"]').first()).toBeAttached();
  await expect(plotted).toHaveCount(nodeCount);
  await expect(paths).toHaveCount(edgeCount);
  await page.getByRole('link', { name: 'Kinship home' }).press('Enter');
  await expect(page.getByRole('combobox', { name: 'Color by' })).toHaveValue('');
  await expect(page).not.toHaveURL(/locality-by/);
});

test('timeline locality filters actual cited cards, resets, and updates the minimap counts', async ({ page, hasTouch }) => {
  const loaded = '/#view=timeline&person=tree-proband&scope=all&locality-by=death&locality=lockport';
  await page.goto(loaded);
  const cards = page.locator('.history-event');
  await expect(page.getByRole('combobox', { name: 'Timeline locality', exact: true })).toHaveValue('lockport');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Otto');
  await expect(page.getByRole('group', { name: 'Timeline filters', exact: true }))
    .toContainText('1 observation across 1 date group');
  if (hasTouch) await page.getByRole('button', { name: 'Open timeline details' }).click();
  const minimap = page.getByRole('slider', { name: 'Timeline scroll position' });
  // The minimap mirrors a moving slice of the reader. On narrow screens the
  // timeline introduction can fill the first viewport before this sole card.
  await page.getByLabel('Complete family timeline', { exact: true }).evaluate(reader => {
    reader.scrollTop = reader.scrollHeight;
  });
  const mark = minimap.locator('[data-minimap-card]');
  await expect(mark).toHaveCount(1);
  await expect(mark).toHaveAttribute('data-minimap-event', await cards.first().getAttribute('id') ?? '');
  if (hasTouch) {
    await page.getByRole('separator', { name: 'Resize timeline details', exact: true }).press('Escape');
    await expect(page.getByLabel('Timeline details', { exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open timeline details', exact: true })).toBeVisible();
  }
  await page.getByRole('combobox', { name: 'Timeline locality', exact: true }).selectOption('');
  await expect(page).not.toHaveURL(/&locality=lockport/);
  await expect.poll(() => cards.count()).toBeGreaterThan(1);
  // Browser history restores the filtered shared URL; the brand has a separate home action.
  await page.goBack();
  await expect(page).toHaveURL(route => route.hash === loaded.slice(1));
  await expect(page.getByRole('combobox', { name: 'Timeline locality', exact: true })).toHaveValue('lockport');
  await expect(cards).toHaveCount(1);
  await page.getByRole('link', { name: 'Kinship home' }).press('Enter');
  await expect(page).toHaveURL(route => route.hash === '#view=tree&person=tree-proband&scope=all');
  await expect(page.getByRole('combobox', { name: 'Color by' })).toHaveValue('');
});
