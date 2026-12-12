import { expect, test } from '@playwright/test';

type PlotData = {
  mode?: string;
  marker?: { size?: number | number[] };
  line?: { width?: number };
};

test('extended tree makes branch colors and optional links easier to see', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=extended&details=0');
  const plot = page.getByTestId('tree-map');
  await expect.poll(() => plot.evaluate(node => {
    const traces = (node as HTMLElement & { data?: PlotData[] }).data ?? [];
    const people = traces.find(trace => trace.mode === 'text+markers');
    return Array.isArray(people?.marker?.size) && people.marker.size.length > 0
      && people.marker.size.every(size => size >= 28)
      && traces.some(trace => trace.mode === 'lines' && (trace.line?.width ?? 0) >= 2.8);
  })).toBe(true);
  for (const name of ['Misso & Paolini', 'Doyle & Barry', 'Extended family']) {
    const swatch = page.locator('.map-legend > span').filter({ hasText: name }).locator('i');
    await expect(swatch).toHaveCSS('width', '14px');
    await expect(swatch).toHaveCSS('height', '14px');
  }
});
