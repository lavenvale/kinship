import { expect, test } from '@playwright/test';

test("life's work outlines coexist with locality and preserve the graph", async ({ page }) => {
  await page.goto('/#view=tree&person=tree-proband&scope=all&details=0&locality-by=death');
  const layer = page.getByRole('checkbox', { name: "Life's work" });
  const names = page.getByRole('checkbox', { name: 'Names', exact: true });
  await expect(names.locator('..')).toHaveClass('branch-select map-toggle');
  await expect(layer.locator('..')).toHaveClass('branch-select map-toggle');
  const plot = page.getByTestId('tree-map');
  const points = plot.locator('.scatterlayer .point');
  const edges = plot.locator('.scatterlayer .js-line');
  await expect.poll(() => points.count()).toBeGreaterThan(100);
  const peopleCount = await points.count();
  const edgeCount = await edges.count();
  await layer.check();
  await expect(page).toHaveURL(/work=1/);
  await expect(page.getByRole('combobox', { name: 'Color by' })).toHaveValue('death');
  await expect(page.getByRole('group', { name: "Life's work outline colors" })).toContainText('Care & household work');
  await expect(plot.locator('.scatterlayer .point[style*="148, 74, 114"]').first()).toBeAttached();
  await expect(points).toHaveCount(peopleCount);
  await expect(edges).toHaveCount(edgeCount);
  await page.reload();
  await expect(layer).toBeChecked();
  await layer.uncheck();
  await expect(page).not.toHaveURL(/work=1/);
  await expect(page.getByRole('group', { name: "Life's work outline colors" })).toHaveCount(0);
});
