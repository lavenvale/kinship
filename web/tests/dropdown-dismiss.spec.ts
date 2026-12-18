import { expect, test } from '@playwright/test';

test('relationship dropdown stays open for checkboxes, then dismisses without swallowing an outside action', async ({ page, isMobile }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all&details=0');
  const menu = page.locator('.relationship-display');
  const summary = menu.locator('summary');
  const activate = (item: typeof summary) => isMobile ? item.tap() : item.click();
  await activate(summary);
  const ancestry = menu.getByRole('checkbox', { name: 'Ancestry', exact: true });
  await expect(ancestry).toBeVisible();
  await activate(ancestry);
  await expect(ancestry).not.toBeChecked();
  await expect(menu).toHaveAttribute('open', '');

  // Underlying controls still see the same pointer action that dismissed the menu.
  const names = page.getByRole('checkbox', { name: 'Names', exact: true });
  await activate(names);
  await expect(names).not.toBeChecked();
  await expect(ancestry).toBeHidden();
});

test('the event types menu dismisses outside and restores summary focus on Escape', async ({ page, isMobile }) => {
  await page.goto('/#view=timeline&person=tree-proband&scope=all');
  const menu = page.locator('.timeline-category-filter');
  const summary = menu.locator('summary');
  const activate = (item: typeof summary) => isMobile ? item.tap() : item.click();
  await activate(summary);
  const birth = menu.getByRole('checkbox', { name: 'Birth and baptism', exact: true });
  await expect(birth).toBeVisible();
  await activate(birth);
  await expect(birth).not.toBeChecked();
  await expect(menu).toHaveAttribute('open', '');

  await activate(page.getByRole('heading', { name: 'The family timeline', exact: true }));
  await expect(birth).toBeHidden();
  await activate(summary);
  await birth.focus();
  await birth.press('Escape');
  await expect(summary).toBeFocused();
  await expect(birth).toBeHidden();
});

test('the searchable root picker dismisses outside without changing the root or blocking scope navigation', async ({ page, isMobile }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=ancestors&details=0');
  const picker = page.getByRole('combobox', { name: 'Ancestor root' });
  await picker.fill('Earl Doyle');
  await expect(picker).toHaveAttribute('aria-expanded', 'true');
  await picker.evaluate(input => { input.dataset.samePicker = 'true'; });
  // The scope controls live above the result list on both desktop and mobile.
  const closeFamily = page.getByRole('link', { name: 'Close family', exact: true });
  if (isMobile) await closeFamily.tap();
  else await closeFamily.click();
  await expect(page).toHaveURL(/person=tree-proband&scope=nearby/);
  await expect(closeFamily).toHaveAttribute('aria-current', 'true');
  const retainedPicker = page.getByRole('combobox', { name: 'Close family root' });
  await expect(retainedPicker).toHaveAttribute('data-same-picker', 'true');
  await expect(retainedPicker).toHaveAttribute('aria-expanded', 'false');
  await expect(retainedPicker).toHaveValue('Emma Doyle');
});
