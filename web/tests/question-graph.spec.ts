import { expect, test } from '@playwright/test';

test('open the public research graph from an actual Plotly marker and return to the same tree', async ({ page, isMobile }) => {
  const person = 'leonard';
  await page.goto(`/#view=tree&person=${person}&scope=nearby&details=0`);
  const plot = page.getByTestId('tree-map');
  await expect(plot).toHaveClass(/js-plotly-plot/);
  await plot.scrollIntoViewIfNeeded();
  const camera = async () => plot.evaluate(el => (el as HTMLElement & { layout: { xaxis: { range: number[] } } }).layout.xaxis.range);
  const point = await plot.evaluate((el, id) => {
    type Axis = { _offset: number; d2p: (v: number) => number };
    const chart = el as HTMLElement & { _fullLayout: { xaxis: Axis; yaxis: Axis };
      data: { customdata?: string[]; x: number[]; y: number[] }[] };
    const { xaxis, yaxis } = chart._fullLayout;
    const box = chart.getBoundingClientRect();
    const trace = chart.data.find(entry => entry.customdata?.includes(id))!;
    const i = trace.customdata!.indexOf(id);
    return { x: box.left + xaxis._offset + xaxis.d2p(trace.x[i]),
      y: box.top + yaxis._offset + yaxis.d2p(trace.y[i]) };
  }, person);
  if (isMobile) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  const action = page.getByRole('region', { name: 'Person graph actions' })
    .getByRole('button', { name: 'Explore research questions' });
  await expect(action).toBeVisible();
  const treeRange = await camera();
  await action.click();

  const graph = page.getByTestId('question-graph');
  await expect(graph).toBeVisible();
  await expect(graph.getByRole('heading')).toContainText('Leonard Fackler');
  await expect(plot).not.toBeVisible();
  await expect(page).toHaveURL(/questions=1/);
  await expect(graph.getByRole('list', { name: 'Question statuses' })).toContainText('Open');
  const questionPlot = graph.getByTestId('question-plot');
  await expect(questionPlot).toHaveClass(/js-plotly-plot/);
  const width = () => questionPlot.evaluate(el => {
    const [left, right] = (el as HTMLElement & { layout: { xaxis: { range: number[] } } }).layout.xaxis.range;
    return right - left;
  });
  const initial = await width();
  await graph.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(width).toBeLessThan(initial * .9);
  await graph.getByRole('list', { name: 'Questions', exact: true })
    .getByRole('button', { name: /Evidence found/ }).first().press('Enter');
  await expect.poll(width).toBeLessThan(initial * .9);
  await expect(page).toHaveURL(/question=/);
  const evidence = graph.getByRole('region', { name: 'Selected question evidence' });
  await expect(evidence.getByRole('list', { name: 'Supporting sources' }).getByRole('link').first()).toHaveAttribute('href', /anchor=source-/);
  const permalink = page.url();
  await graph.getByRole('button', { name: 'Back to tree' }).click();
  await expect(graph).toHaveCount(0);
  await expect(plot).toBeVisible();
  await expect(page).toHaveURL(/person=leonard&scope=nearby/);
  await expect.poll(camera).toEqual(treeRange);
  await page.goto(permalink);
  await page.reload();
  await expect(evidence).toBeVisible();
});

test('a protected profile cannot open a research graph from a crafted URL', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all&questions=1&question=birth');
  await expect(page.getByTestId('tree-map')).toBeVisible();
  await expect(page.getByTestId('question-graph')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Explore research questions' })).toHaveCount(0);
});
