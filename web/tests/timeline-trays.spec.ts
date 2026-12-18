import { expect, test } from '@playwright/test';

test('timeline trays dismiss, reopen and resize without altering the view link', async ({ page, context }, info) => {
  const mobile = info.project.name === 'mobile';
  await page.goto('/#view=timeline&person=tree-proband&scope=all');
  const index = page.getByRole('complementary', { name: 'Timeline directory', exact: true });
  const details = page.getByRole('complementary', { name: 'Timeline details', exact: true });
  await expect(page.getByRole('button', { name: 'Years', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open the full-size linear calendar study', exact: true })).toHaveCount(0);
  await expect(page.locator('.timeline-tools')).toHaveCount(0);
  if (mobile) await page.getByRole('button', { name: 'Open timeline index' }).tap();
  await expect(index).toBeVisible();
  const separator = page.getByRole('separator', { name: 'Resize timeline index' });
  const original = Number(await separator.getAttribute('aria-valuenow'));
  await separator.focus();
  await page.keyboard.press('ArrowRight');
  await expect(separator).toHaveAttribute('aria-valuenow', String(original + 16));
  if (!mobile) {
    const box = await separator.boundingBox();
    if (!box) throw new Error('Missing timeline divider');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 48, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(separator).toHaveAttribute('aria-valuenow', String(original + 64));
  }
  await separator.click();
  await expect(index).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open timeline index' })).toBeFocused();
  if (mobile) await page.getByRole('button', { name: 'Open timeline details' }).tap();
  await expect(details).toBeVisible();
  const right = page.getByRole('separator', { name: 'Resize timeline details' });
  const rightWidth = Number(await right.getAttribute('aria-valuenow'));
  await right.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(right).toHaveAttribute('aria-valuenow', String(rightWidth + 16));
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  const closedRight = page.getByRole('button', { name: 'Open timeline details' });
  if (mobile) await closedRight.press('Enter');
  else await closedRight.hover();
  await expect(details.getByRole('region', { name: 'Timeline minimap' })).toBeVisible();
  await expect(details.getByRole('combobox', { name: 'Timeline family branch' })).toHaveCount(0);
  if (mobile) await page.getByRole('separator', { name: 'Resize timeline details' }).press('Escape');
  await expect(page.getByRole('group', { name: 'Timeline filters', exact: true })
    .getByRole('combobox', { name: 'Timeline family branch' })).toBeVisible();
  await expect(page).toHaveURL(/#view=timeline&person=tree-proband&scope=all$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));

  const share = page.getByRole('button', { name: 'Share', exact: true });
  await expect(share).toBeVisible();
  await expect(share).toHaveText('');
  await expect(share.locator('svg')).toHaveCount(1);
  if (!mobile) {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await share.click();
    await expect(page.getByRole('status').filter({ hasText: 'Link copied' })).toHaveCount(1);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
  }
});

test('shared footer is centered without narrowing the whole-tree workspace', async ({ page }, info) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all');
  await expect(page.locator('.tree-plot.js-plotly-plot')).toBeVisible();
  await expect(page.locator('footer')).toHaveCount(1);
  const footer = page.locator('.lavenvale-footer__inner');
  await expect(footer).toBeVisible();
  const layout = await footer.evaluate(element => {
    const outer = element.closest('footer')!.getBoundingClientRect();
    const inner = element.getBoundingClientRect();
    const workspace = document.querySelector('.workspace')!.getBoundingClientRect();
    const rootRem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gutter = Math.max(rootRem, innerWidth * .04);
    return { viewport: innerWidth, outerWidth: outer.width, workspaceWidth: workspace.width,
      expected: Math.min(72 * rootRem, outer.width - 2 * gutter), innerWidth: inner.width,
      left: inner.left - outer.left, right: outer.right - inner.right };
  });
  expect(layout.outerWidth).toBeCloseTo(layout.viewport, 0);
  expect(layout.workspaceWidth).toBeCloseTo(layout.viewport, 0);
  expect(layout.innerWidth).toBeCloseTo(layout.expected, 0);
  expect(layout.left).toBeCloseTo(layout.right, 0);
  await page.screenshot({ path: info.outputPath('whole-tree-shared-footer.png') });
});

test('direct-linked tree details share the timeline divider behavior', async ({ page, isMobile }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all&details=1');
  const details = page.getByRole('complementary', { name: 'Person details' });
  const directory = page.getByRole('complementary', { name: 'People directory' });
  const right = page.getByRole('separator', { name: 'Resize person details' });
  await expect(details).toBeVisible();
  const width = Number(await right.getAttribute('aria-valuenow'));
  await right.press('ArrowRight');
  await expect(right).toHaveAttribute('aria-valuenow', String(width - 16));
  if (isMobile) await right.tap();
  else {
    const box = await right.boundingBox();
    if (!box) throw new Error('Missing person details divider');
    const y = box.y + box.height / 2;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 25, y, { steps: 4 });
    await page.mouse.up();
    await expect(right).toHaveAttribute('aria-valuenow', String(width + 9));
    await right.click();
  }
  await expect(details).toBeHidden();
  await expect(page).toHaveURL(/person=tree-proband&scope=all&details=0$/);
  if (isMobile) {
    await page.getByRole('button', { name: 'Open people directory' }).tap();
    await expect(directory).toBeVisible();
  } else await expect(directory).toBeVisible();
  const closedRight = page.getByRole('button', { name: 'Open person details' });
  if (isMobile) await closedRight.tap();
  else await closedRight.hover();
  await expect(details).toBeVisible();
  if (isMobile) await expect(directory).toBeHidden();
  await expect(page).toHaveURL(/person=tree-proband&scope=all&details=1$/);
});

test('tree, timeline and records routes have just the corporate footer', async ({ page }) => {
  const routes = ['view=tree&person=tree-proband&scope=nearby&details=1',
    ...['tree', 'timeline', 'library'].map(view => `view=${view}&person=tree-proband&scope=all`)];
  for (const route of routes) {
    await page.goto(`/#${route}`);
    await expect(page.getByRole('navigation', { name: 'Lavenvale sites' })).toBeVisible();
    await expect(page.locator('footer')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveClass('lavenvale-footer');
    await expect(page.locator('.map-toolbar button[aria-controls=directory-tray]')).toHaveCount(0);
  }
});

test('timeline controls stay together and unavailable options remain visible', async ({ page }) => {
  await page.goto('/#view=timeline&q=zzzzzz-no-record-matches');
  const controls = page.getByRole('group', { name: 'Timeline filters', exact: true });
  const reader = page.getByLabel('Complete family timeline');
  await expect(controls).toBeVisible();
  await expect(controls.getByRole('combobox', { name: 'Timeline family branch' })).toBeDisabled();
  await expect(controls.getByRole('combobox', { name: 'Timeline locality', exact: true })).toBeDisabled();
  await expect(controls.getByRole('checkbox', { name: 'Detailed view' })).toBeDisabled();
  await expect(controls.getByText('0 observations across 0 date groups.')).toBeVisible();
  const bounds = await controls.boundingBox();
  const readerBounds = await reader.boundingBox();
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(readerBounds!.y + 1);
  await controls.locator('.timeline-category-filter > summary').click();
  await expect(controls.getByRole('button', { name: 'Hide all types' })).toBeDisabled();
  await expect(controls.getByRole('checkbox', { name: 'Birth and baptism' })).toBeDisabled();
});
