import { expect, test } from '@playwright/test';

test('choose the root person of Ancestors and share the result', async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all');
  await page.getByRole('link', { name: 'Ancestors', exact: true }).click();
  const picker = page.getByRole('combobox', { name: 'Ancestor root' });
  await expect(picker).toHaveValue('Emma Doyle');
  await picker.fill('Leonard Fackler');
  await expect(page.getByRole('option', { name: 'Leonard Fackler' })).toBeVisible();
  await picker.press('Enter');
  await expect(page).toHaveURL(/person=leonard.*scope=ancestors/);
  const plot = page.getByTestId('tree-map');
  await expect(plot).toHaveAttribute('aria-label', /showing 3 people/);
  await expect.poll(() => plot.evaluate(element => {
    const chart = element as HTMLElement & { data?: { customdata?: string[] }[] };
    return chart.data?.find(trace => trace.customdata?.includes('leonard'))?.customdata?.slice().sort();
  })).toEqual(['elizabeth-older', 'jonathan-sr', 'leonard']);
  await page.reload();
  await expect(picker).toHaveValue('Leonard Fackler');
});

test('selecting a person highlights ancestors; empty space clears but drag does not', async ({ page, isMobile }) => {
  await page.goto('/#view=tree&person=leonard&scope=all&details=0');
  const plot = page.getByTestId('tree-map');
  await expect(plot).toHaveAttribute('aria-label', /Selected ancestral line highlighted/);
  const capture = () => plot.evaluate(el => {
    const chart = el as HTMLElement & {
      data: { customdata?: string[]; marker?: { color: string[] } }[];
    };
    const trace = chart.data.find(item => item.customdata?.includes('leonard'));
    const color = (id: string) => trace!.marker?.color[trace!.customdata!.indexOf(id)];
    return [color('leonard'), color('elizabeth-older'), color('tree-proband')];
  });
  await expect.poll(capture).toEqual(['#76508f', '#76508f', '#b2aab7']);
  await plot.scrollIntoViewIfNeeded();
  const { x, y } = await plot.evaluate(el => {
    type Axis = { _offset: number; d2p: (value: number) => number };
    const chart = el as HTMLElement & {
      _fullLayout: { xaxis: Axis; yaxis: Axis };
      data: { customdata?: string[]; x: number[]; y: number[] }[];
    };
    const trace = chart.data.find(item => item.customdata?.includes('leonard'))!;
    const { xaxis, yaxis } = chart._fullLayout;
    const bounds = chart.getBoundingClientRect();
    const box = chart.querySelector('.nsewdrag')!.getBoundingClientRect();
    const points = trace.x.map((value, i) => ({
      x: bounds.left + xaxis._offset + xaxis.d2p(value),
      y: bounds.top + yaxis._offset + yaxis.d2p(trace.y[i]),
    }));
    for (let y = Math.max(20, box.top + 18); y < Math.min(innerHeight - 48, box.bottom - 48); y += 9) {
      for (let x = box.left + 18; x < box.right - 52; x += 9) {
        if (!chart.contains(document.elementFromPoint(x, y))) continue;
        if (points.every(point => Math.hypot(point.x - x, point.y - y) > 26)) return { x, y };
      }
    }
    throw new Error('No blank point in the visible plot');
  });
  if (!isMobile) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 45, y + 35, { steps: 5 });
    await page.mouse.move(x, y, { steps: 5 });
    await page.mouse.up();
    await expect(plot).toHaveAttribute('aria-label', /Selected ancestral line highlighted/);
    await page.mouse.click(x, y);
  } else {
    await page.touchscreen.tap(x, y);
  }
  await expect(page).toHaveURL(/person=tree-proband/);
  await expect(plot).not.toHaveAttribute('aria-label', /Selected ancestral line highlighted/);
  await expect.poll(async () => (await capture())[2]).not.toBe('#b2aab7');
  const point = await plot.evaluate(el => {
    type Axis = { _offset: number; d2p: (value: number) => number };
    const chart = el as HTMLElement & {
      _fullLayout: { xaxis: Axis; yaxis: Axis };
      data: { customdata?: string[]; x: number[]; y: number[] }[];
    };
    const trace = chart.data.find(item => item.customdata?.includes('leonard'))!;
    const { xaxis, yaxis } = chart._fullLayout;
    const bounds = chart.getBoundingClientRect();
    const box = chart.querySelector('.nsewdrag')!.getBoundingClientRect();
    const points = trace.x.map((value, i) => ({ id: trace.customdata![i],
      x: bounds.left + xaxis._offset + xaxis.d2p(value),
      y: bounds.top + yaxis._offset + yaxis.d2p(trace.y[i]),
    }));
    const separation = (candidate: (typeof points)[number]) => Math.min(...points
      .filter(other => other.id !== candidate.id).map(other => Math.hypot(other.x - candidate.x, other.y - candidate.y)));
    const [point] = points.filter(candidate => candidate.id !== 'tree-proband'
      && candidate.x > box.left + 5 && candidate.x < box.right - 5
      && candidate.y > Math.max(5, box.top + 5) && candidate.y < Math.min(innerHeight - 5, box.bottom - 5)
      && chart.contains(document.elementFromPoint(candidate.x, candidate.y)))
      .sort((a, b) => separation(b) - separation(a));
    if (!point) throw new Error('No isolated visible person marker');
    return point;
  });
  if (isMobile) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect.poll(() => new URLSearchParams(new URL(page.url()).hash.slice(1)).get('person')).toBe(point.id);
  await expect(page).toHaveURL(/highlight=1/);
  await expect(plot).toHaveAttribute('aria-label', /Selected ancestral line highlighted/);
  await plot.press('Escape');
  await expect(page).toHaveURL(/person=tree-proband/);
});

test('the direct-linked Ancestors view includes the proband’s parent paths and can show sourced links only', async ({ page, isMobile }) => {
  const exact = '/#view=tree&person=tree-proband&scope=ancestors&details=1';
  await page.goto(exact);
  const plot = page.getByTestId('tree-map');
  const plottedPeople = () => plot.evaluate(element => {
    const chart = element as HTMLElement & { data?: { customdata?: string[] }[] };
    return chart.data?.find(trace => trace.customdata?.includes('tree-proband'))?.customdata ?? [];
  });
  await expect.poll(plottedPeople).toEqual(expect.arrayContaining(['tree-proband', 'maternal-link', 'doyle-start', 'roger', 'janet-barry']));
  expect(await plottedPeople()).not.toContain('john-doyle-uncle');
  expect(await plottedPeople()).not.toContain('james-wooldridge-sr');
  expect(await plottedPeople()).not.toContain('scott-miller');
  await expect(page.getByText('Provisional / family reported', { exact: true })).toBeVisible();

  if (isMobile) await page.getByRole('separator', { name: 'Resize person details' }).tap();
  const evidence = page.getByRole('combobox', { name: 'Ancestor evidence' });
  await expect(evidence).toHaveValue('recorded');
  await evidence.selectOption('sourced');
  await expect(page).toHaveURL(/ancestry=sourced/);
  await expect.poll(plottedPeople).toEqual(['tree-proband']);
  await page.reload();
  await expect(evidence).toHaveValue('sourced');

  await page.goto(`${exact}&reported=0`);
  await expect(evidence).toHaveValue('sourced');
  await expect.poll(plottedPeople).toEqual(['tree-proband']);
});

test('search the existing roots, disambiguate names, and share Earl’s Ancestors view', async ({ page, isMobile }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=ancestors&details=1');
  await expect(page.getByRole('complementary', { name: 'Person details' })).toBeVisible();
  if (isMobile) await page.getByRole('separator', { name: 'Resize person details' }).tap();
  const picker = page.getByRole('combobox', { name: 'Ancestor root' });
  await expect(picker).toHaveValue('Emma Doyle');

  await picker.fill('no person matches this');
  await expect(page.getByText('No matching people', { exact: true })).toBeVisible();
  await expect(page.locator('.ancestor-picker').getByRole('option')).toHaveCount(0);
  await picker.press('Escape');
  await expect(picker).toHaveValue('Emma Doyle');
  await expect(page).toHaveURL(/person=tree-proband&scope=ancestors/);

  await picker.click();
  await picker.fill('Éarl Dóyle');
  const options = page.getByRole('listbox', { name: 'Matching people' });
  await expect(options.getByRole('option')).toHaveText(['Earl James Doyle', 'James Earl Doyle']);
  await picker.press('ArrowDown');
  const james = options.getByRole('option', { name: 'James Earl Doyle', exact: true });
  await expect(picker).toHaveAttribute('aria-activedescendant', (await james.getAttribute('id'))!);
  await picker.press('ArrowUp');
  const earl = options.getByRole('option', { name: 'Earl James Doyle', exact: true });
  await expect(picker).toHaveAttribute('aria-activedescendant', (await earl.getAttribute('id'))!);
  if (isMobile) await earl.tap();
  else await picker.press('Enter');

  await expect(page).toHaveURL(/person=earl-james-doyle&scope=ancestors/);
  await expect(picker).toHaveValue('Earl James Doyle');
  await expect(options).toBeHidden();
  const plottedPeople = () => page.getByTestId('tree-map').evaluate(element => {
    const chart = element as HTMLElement & { data?: { customdata?: string[] }[] };
    return chart.data?.find(trace => trace.customdata?.includes('earl-james-doyle'))?.customdata ?? [];
  });
  await expect.poll(plottedPeople).toEqual(expect.arrayContaining(['earl-james-doyle', 'john-m-doyle', 'frances-e-doyle']));
  expect(await plottedPeople()).not.toContain('tree-proband');
  expect(await plottedPeople()).not.toContain('janet-barry');
  await page.reload();
  await expect(picker).toHaveValue('Earl James Doyle');
  await expect(page.getByTestId('tree-map')).toBeVisible();
});

test('Close family searches for another root and shows that person’s immediate family', async ({ page, isMobile }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=nearby&details=1');
  await expect(page.getByRole('complementary', { name: 'Person details' })).toBeVisible();
  if (isMobile) await page.getByRole('separator', { name: 'Resize person details' }).tap();
  const picker = page.getByRole('combobox', { name: 'Close family root' });
  await expect(picker).toHaveValue('Emma Doyle');
  const plot = page.getByTestId('tree-map');
  const plottedPeople = () => plot.evaluate(element => {
    const chart = element as HTMLElement & { data?: { customdata?: string[] }[] };
    return chart.data?.find(trace => trace.customdata?.length)?.customdata ?? [];
  });
  await expect.poll(plottedPeople).toContain('tree-proband');
  await picker.fill('Earl James');
  const option = page.getByRole('option', { name: 'Earl James Doyle', exact: true });
  await expect(option).toBeVisible();
  if (isMobile) await option.tap();
  else await picker.press('Enter');
  await expect(page).toHaveURL(/person=earl-james-doyle&scope=nearby/);
  await expect.poll(plottedPeople).toContain('earl-james-doyle');
  await expect.poll(plottedPeople).toContain('janet-barry');
  expect(await plottedPeople()).not.toContain('tree-proband');
  await plot.press('Escape');
  await expect(picker).toHaveValue('Earl James Doyle');
  await expect(page).toHaveURL(/person=earl-james-doyle&scope=nearby/);
  await page.reload();
  await expect(picker).toHaveValue('Earl James Doyle');
  await expect.poll(plottedPeople).toContain('earl-james-doyle');
});
