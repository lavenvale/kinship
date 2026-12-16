import { expect, test } from '@playwright/test';

test('Extended tree is shareable and does not change the default core graph', async ({ page }) => {
  await page.goto('/');
  const views = page.getByRole('group', { name: 'Tree view' });
  const core = views.getByRole('link', { name: 'Whole tree' });
  const extended = views.getByRole('link', { name: 'Extended tree' });
  await expect(core).toHaveAttribute('aria-current', 'true');
  const title = page.getByTestId('tree-map');
  const count = Number((await title.getAttribute('aria-label'))?.match(/showing (\d+) people/)?.[1]);
  expect(count).toBeGreaterThan(0);
  await extended.click();
  await expect(page).toHaveURL(/scope=extended/);
  await expect(extended).toHaveAttribute('aria-current', 'true');
  await expect.poll(async () => Number((await title.getAttribute('aria-label'))?.match(/showing (\d+) people/)?.[1])).toBeGreaterThan(count);
  const allPeople = (await title.getAttribute('aria-label'))!;
  const depth = page.getByRole('combobox', { name: 'Extension depth' });
  await expect(depth).toHaveValue('all');
  await expect(depth.getByRole('option', { name: 'Show all' })).toHaveCount(1);
  await expect(page.getByText('Up to three reviewed links beyond each endpoint.')).toHaveCount(0);
  await depth.selectOption('1');
  await expect(page).toHaveURL(/extended-depth=1/);
  await expect(title).not.toHaveAttribute('aria-label', allPeople);
  await page.reload();
  await expect(depth).toHaveValue('1');
  await expect(extended).toHaveAttribute('aria-current', 'true');
  await depth.selectOption('all');
  await expect(page).not.toHaveURL(/extended-depth=/);
  await expect(title).toHaveAttribute('aria-label', allPeople);
  await core.click();
  await expect(title).toHaveAttribute('aria-label', new RegExp(`showing ${count} people`));
});

test('only additional people use the extended-family plot color', async ({ page }) => {
  await page.goto('/');
  const map = page.getByTestId('tree-map');
  const views = page.getByRole('group', { name: 'Tree view' });
  const legend = page.getByText('Extended family', { exact: true });
  const colors = () => map.evaluate(el => {
    const chart = el as HTMLElement & { data?: { customdata?: string[]; marker?: { color: string[] } }[] };
    const people = chart.data?.find(trace => trace.customdata?.includes('tree-proband'));
    return Object.fromEntries(people?.customdata?.map((id, index) => [id, people.marker?.color[index]]) ?? []);
  });
  await expect.poll(async () => (await colors())['tree-proband']).toBeTruthy();
  const whole = await colors();
  await expect(legend).toHaveCount(0);

  await views.getByRole('link', { name: 'Extended tree' }).click();
  await expect(legend).toBeVisible();
  await expect.poll(async () => (await colors())['barbara-j-ostrowski']).toBe('#b65b24');
  const extended = await colors();
  const extra = Object.entries(extended).filter(([id]) => !(id in whole));
  expect(extra.length).toBeGreaterThan(0);
  expect(extra.every(([, color]) => color === '#b65b24')).toBe(true);
  expect(Object.entries(whole).every(([id, color]) => extended[id] === color)).toBe(true);

  await views.getByRole('link', { name: 'Whole tree' }).click();
  await expect(legend).toHaveCount(0);
  await expect.poll(colors).toEqual(whole);
});


test('Extended tree can reveal public unverified links and restore the checked view after reload', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=extended&details=0');
  const optional = page.getByRole('checkbox', { name: 'Show unverified links' });
  const map = page.getByTestId('tree-map');
  const researchLayer = () => map.evaluate(element => {
    const chart = element as HTMLElement & { data?: { customdata?: string[]; line?: { dash?: string } }[] };
    return {
      people: chart.data?.find(trace => trace.customdata?.includes('tree-proband'))?.customdata ?? [],
      dottedLines: chart.data?.filter(trace => trace.line?.dash === 'dot').length ?? 0,
    };
  });
  await expect(optional).not.toBeChecked();
  await expect.poll(async () => (await researchLayer()).people.length).toBeGreaterThan(0);
  const off = await researchLayer();
  expect(off.dottedLines).toBe(0);
  expect(off.people).not.toContain('lynde-ellis-1815');
  await optional.check();
  await expect(page).toHaveURL(/unverified=1/);
  await expect.poll(async () => (await researchLayer()).people).toContain('lynde-ellis-1815');
  await expect.poll(async () => (await researchLayer()).dottedLines).toBeGreaterThan(0);
  await expect(page.getByText('Unverified / family reported', { exact: true })).toBeVisible();
  await page.reload();
  await expect(optional).toBeChecked();
  await optional.uncheck();
  await expect(page).not.toHaveURL(/unverified=/);
  await expect.poll(researchLayer).toEqual(off);
});
