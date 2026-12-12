import { expect, test } from '@playwright/test';

const home = '#view=tree&person=tree-proband&scope=all';

test('the site title returns a custom tree to Kinship home without a page reload', async ({ page }) => {
  const loaded = '/#view=tree&person=tree-proband&scope=ancestors&details=0&labels=0&ancestry=sourced';
  await page.goto(loaded);
  const brand = page.getByRole('link', { name: 'Kinship home', exact: true });
  const names = page.getByRole('checkbox', { name: 'Names' });
  const plot = page.getByTestId('tree-map');
  await expect(brand).toHaveAttribute('href', home);
  await expect(names).not.toBeChecked();
  await expect(plot).toHaveAttribute('aria-label', /showing/);
  await plot.evaluate(element => { element.dataset.beforeTitleClick = 'true'; });
  await page.locator('html').evaluate(element => { element.dataset.sameDocument = 'true'; });

  const title = brand.locator('.brand-mark + span');
  await expect(title).toContainText('Kinship');
  // React must not intercept browser modifier-click navigation. Observe after
  // its delegated handler, then prevent the synthetic event opening a new tab.
  await title.evaluate(element => {
    const inspect = (event: MouseEvent) => {
      element.setAttribute('data-modifier-intercepted', String(event.defaultPrevented));
      event.preventDefault();
    };
    window.addEventListener('click', inspect, { once: true });
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
  });
  await expect(title).toHaveAttribute('data-modifier-intercepted', 'false');
  await expect(page).toHaveURL(route => route.hash === loaded.slice(1));
  await title.click();
  await expect(page).toHaveURL(route => route.hash === home);
  await expect(names).toBeChecked();
  await expect(page.getByRole('link', { name: 'Whole tree' })).toHaveAttribute('aria-current', 'true');
  await expect(plot).toHaveAttribute('aria-label', /showing/);
  await expect(plot).not.toHaveAttribute('data-before-title-click');
  await expect(page.locator('html')).toHaveAttribute('data-same-document', 'true');

  await page.goBack();
  await expect(page).toHaveURL(route => route.hash === loaded.slice(1));
  await expect(names).not.toBeChecked();
  await brand.press('Enter');
  await expect(page).toHaveURL(route => route.hash === home);
});

test('the Kinship logo takes a filtered timeline back to the default tree', async ({ page, isMobile }) => {
  await page.goto('/#view=timeline&person=tree-proband&scope=all&year=1950&hide-events=birth');
  const reader = page.getByLabel('Complete family timeline');
  await expect(reader.locator('#year-1950')).toBeInViewport();
  const brand = page.getByRole('link', { name: 'Kinship home', exact: true });
  const mark = brand.locator('.brand-mark');
  if (isMobile) await mark.tap();
  else await mark.click();
  await expect(page).toHaveURL(route => route.hash === home);
  await expect(reader).toBeHidden();
  await expect(page.getByTestId('tree-map')).toHaveAttribute('aria-label', /showing/);
});

test('the Kinship title also returns from the Records Library', async ({ page }) => {
  await page.goto('/#view=library&person=tree-proband&scope=all');
  await page.getByRole('link', { name: 'Kinship home', exact: true }).press('Enter');
  await expect(page).toHaveURL(route => route.hash === home);
  await expect(page.getByTestId('tree-map')).toHaveAttribute('aria-label', /showing/);
});
