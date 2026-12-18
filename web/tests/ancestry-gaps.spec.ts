import { expect, test } from '@playwright/test';

test('Sadie’s shared whole-tree view shows the cited gap without turning it into a parent', async ({ page }) => {
  const path = '/#view=tree&person=sadie-richard-grandchild&scope=all&highlight=1';
  await page.goto(path);
  const plot = page.getByTestId('tree-map');
  await expect(plot).toHaveAttribute('aria-label', /Dashed links skip generations/);
  const sample = () => plot.evaluate(el => {
    const chart = el as HTMLElement & {
      data?: { customdata?: string[]; marker?: { color: string[] }; name?: string; line?: { dash?: string; width?: number } }[];
    };
    const trace = chart.data?.find(item => item.customdata?.includes('sadie-richard-grandchild'));
    const ids = ['sadie-richard-grandchild', 'richard-miller', 'jesse-miller', 'mildred-robertson', 'sharon-miller'];
    return {
      colors: ids.map(id => trace?.marker?.color[trace.customdata?.indexOf(id) ?? -1]),
      highlightedGap: chart.data?.some(item => item.name === 'Cited link across generations'
        && item.line?.dash === 'dash' && item.line.width === 2.4),
      visibleGap: chart.data?.some(item => item.name === 'Cited link across generations'),
    };
  });
  await expect.poll(async () => (await sample()).highlightedGap).toBe(true);
  const { colors } = await sample();
  for (const color of colors.slice(0, 4)) {
    expect(color).toBeTruthy();
    expect(color).not.toBe('#b2aab7');
  }
  expect(colors[4]).toBe('#b2aab7');

  await page.goto(`${path}&hide-links=ancestry`);
  await expect(plot).toHaveAttribute('aria-label', /Selected ancestral line highlighted/);
  await expect(plot).not.toHaveAttribute('aria-label', /Dashed links skip generations/);
  await expect.poll(async () => (await sample()).visibleGap).toBe(false);
});
