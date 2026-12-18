import { expect, test } from '@playwright/test';

test('plot configuration appears above every Kinship tree view', async ({ page }) => {
  const toolbar = page.locator('.map-toolbar');
  const names = page.getByRole('checkbox', { name: 'Names', exact: true });
  const plot = page.getByTestId('tree-map');
  for (const scope of ['ancestors', 'nearby', 'all']) {
    await page.goto(`/#view=tree&person=tree-proband&scope=${scope}&details=0`);
    await expect(plot).toBeVisible();
    await expect(names).toHaveCount(1);
    await expect(toolbar.getByRole('checkbox', { name: 'Names', exact: true })).toBeVisible();
    await expect(page.locator('.map-legend').getByRole('checkbox')).toHaveCount(0);
    const controlsBounds = await toolbar.boundingBox();
    const plotBounds = await plot.boundingBox();
    expect(controlsBounds!.y + controlsBounds!.height).toBeLessThanOrEqual(plotBounds!.y);
  }

  const axisRange = () => plot.evaluate(element => {
    const chart = element as HTMLElement & { _fullLayout: { xaxis: { range: number[] } } };
    return chart._fullLayout.xaxis.range.slice();
  });
  await expect(plot).toHaveClass(/js-plotly-plot/);
  const initialRange = await axisRange();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(axisRange).not.toEqual(initialRange);
  const zoomed = await axisRange();

  await names.uncheck();
  await expect(page).toHaveURL(/scope=all&labels=0&details=0/);
  await expect.poll(() => plot.locator('.textpoint text').evaluateAll(nodes => nodes.every(node => !node.textContent?.trim()))).toBe(true);
  await expect.poll(axisRange).toEqual(zoomed);
  await page.reload();
  await expect(names).not.toBeChecked();
});

test('timeline display controls stay above records and the library has no plot controls', async ({ page }) => {
  await page.goto('/#view=timeline');
  const timeline = page.locator('.history-reader');
  const recordOptions = page.locator('.timeline-record-options');
  await expect(recordOptions).toBeVisible();
  const optionsBounds = await recordOptions.boundingBox();
  const readerBounds = await timeline.boundingBox();
  expect(optionsBounds!.y + optionsBounds!.height).toBeLessThanOrEqual(readerBounds!.y);
  await expect(page.getByRole('checkbox', { name: 'Names', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Records library', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The records library', exact: true })).toBeVisible();
  await expect(page.locator('.map-toolbar')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Names', exact: true })).toHaveCount(0);
});

test('relationship filters keep placed people, the camera and shared options intact', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all&details=0');
  const plot = page.getByTestId('tree-map');
  const map = page.locator('.map-frame');
  const menu = page.locator('.relationship-display');
  const summary = menu.locator('summary');
  const snapshot = () => plot.evaluate(element => {
    const chart = element as HTMLElement & {
      data: { mode?: string; name?: string; customdata?: string[]; x?: number[]; y?: number[] }[];
      _fullLayout: { xaxis: { range: number[] }; yaxis: { range: number[] } };
    };
    const people = chart.data.find(trace => trace.mode === 'text+markers')!;
    return { identityPositions: [people.customdata, people.x, people.y],
      frame: [chart._fullLayout.xaxis.range, chart._fullLayout.yaxis.range],
      edges: [...new Set(chart.data.flatMap(trace => trace.mode === 'lines' ? [trace.name] : []))] };
  });
  await expect(plot).toHaveClass(/js-plotly-plot/);
  await expect(summary).toBeVisible();
  await map.getByRole('button', { name: 'Zoom in' }).click();
  const first = await snapshot();
  expect(first.edges).toContain('Spouses / partners');
  await summary.click();
  await menu.getByRole('checkbox', { name: 'Spouses / partners' }).uncheck();
  await expect(page).toHaveURL(/hide-links=partners/);
  await expect.poll(async () => (await snapshot()).edges).not.toContain('Spouses / partners');
  expect(await snapshot()).toMatchObject({ identityPositions: first.identityPositions, frame: first.frame });
  await expect(page.locator('.map-legend')).toContainText('Spouses / partners');
  await page.reload();
  await summary.click();
  await expect(menu.getByRole('checkbox', { name: 'Spouses / partners' })).not.toBeChecked();
  await menu.getByRole('button', { name: 'Show all relationships' }).click();
  await expect(page).not.toHaveURL(/hide-links=/);
  await expect.poll(async () => (await snapshot()).edges).toContain('Spouses / partners');
});

test('hiding ancestry lines leaves the direct ancestor graph in place', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=ancestors&details=0');
  const plot = page.getByTestId('tree-map');
  await expect(plot).toHaveClass(/js-plotly-plot/);
  const before = await plot.getAttribute('aria-label');
  expect(Number(before?.match(/showing (\d+) people/)?.[1])).toBeGreaterThan(1);
  const countLinks = async () => Number((await page.locator('.map-count').textContent())?.match(/(\d+) source links/)?.[1]);
  const edgeNames = () => plot.evaluate(element => {
    const chart = element as HTMLElement & { data: { mode?: string; name?: string }[] };
    return chart.data.flatMap(trace => trace.mode === 'lines' ? [trace.name] : []);
  });
  await expect.poll(edgeNames).toContain('Ancestry');
  expect(await edgeNames()).not.toContain('Spouses / partners');
  const originalLinks = await countLinks();
  expect(originalLinks).toBeGreaterThan(0);
  await page.locator('.relationship-display summary').click();
  await page.getByRole('checkbox', { name: 'Ancestry', exact: true }).uncheck();
  await expect(page).toHaveURL(/hide-links=ancestry/);
  await expect.poll(countLinks).toBe(0);
  await expect.poll(edgeNames).not.toContain('Ancestry');
  await expect(plot).toHaveAttribute('aria-label', before!);
  const browse = page.getByRole('button', { name: 'Browse relationships' });
  await expect(browse).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Ancestry', exact: true }).check();
  await expect.poll(countLinks).toBe(originalLinks);
  await expect(browse).toBeEnabled();
});

test('page actions sit above filters when the toolbar wraps', async ({ page }) => {
  for (const width of [430, 1050]) {
    await page.setViewportSize({ width, height: 840 });
    for (const view of ['tree', 'timeline']) {
      await page.goto(`/#view=${view}&person=tree-proband&scope=all&details=0`);
      const toolbar = page.locator('.map-toolbar');
      const actions = page.locator('.view-heading').getByRole('group', { name: view === 'tree' ? 'Plot actions' : 'Page actions' });
      await expect(actions.getByRole('button', { name: 'Share', exact: true })).toBeVisible();
      await expect(actions.getByRole('button', { name: 'Download PNG', exact: true })).toHaveCount(view === 'tree' ? 1 : 0);
      await expect(toolbar.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
      const actionBounds = await actions.boundingBox();
      const filterBounds = await toolbar.boundingBox();
      expect(actionBounds!.y + actionBounds!.height).toBeLessThanOrEqual(filterBounds!.y);
      const layout = await toolbar.evaluate(node => {
        const box = node.getBoundingClientRect();
        return { wraps: getComputedStyle(node).flexWrap === 'wrap',
          fits: Array.from(node.children).every(child => child.getBoundingClientRect().right <= box.right + 1) };
      });
      expect(layout).toEqual({ wraps: true, fits: true });
    }
  }
});
