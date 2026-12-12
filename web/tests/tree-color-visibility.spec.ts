import { expect, test } from '@playwright/test';

type PlotData = {
  mode?: string;
  marker?: { size?: number | number[]; symbol?: string };
  line?: { width?: number };
};

test('tree node size defaults to Medium and leaves the larger legend unchanged', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=extended&details=0');
  const size = page.getByRole('combobox', { name: 'Node size' });
  const plot = page.getByTestId('tree-map');
  const measures = () => plot.evaluate(node => {
    const traces = (node as HTMLElement & { data?: PlotData[] }).data ?? [];
    const markers = traces.find(trace => trace.mode === 'text+markers')?.marker?.size;
    const household = traces.find(trace => trace.mode === 'markers' && trace.marker?.symbol === 'diamond');
    const lines = traces.filter(trace => trace.mode === 'lines').map(trace => trace.line?.width ?? 0);
    return { smallest: Array.isArray(markers) && markers.length ? Math.min(...markers) : 0,
      household: household?.marker?.size, lines };
  });
  await expect(size).toHaveValue('medium');
  await expect.poll(measures).toMatchObject({ smallest: 14, household: 6 });
  const { lines } = await measures();
  expect(lines).toContain(1.4);
  expect(Math.max(...lines)).toBeLessThanOrEqual(2.4);

  for (const [option, smallest, household] of [['small', 10, 4], ['large', 28, 12], ['medium', 14, 6]] as const) {
    await size.selectOption(option);
    await expect.poll(measures).toMatchObject({ smallest, household, lines });
    for (const name of ['Misso & Paolini', 'Doyle & Barry', 'Extended family']) {
      const swatch = page.locator('.map-legend > span').filter({ hasText: name }).locator('i');
      await expect(swatch).toHaveCSS('width', '14px');
      await expect(swatch).toHaveCSS('height', '14px');
    }
  }
});
