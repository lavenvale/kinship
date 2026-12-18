import { expect, test } from '@playwright/test';

for (const scope of ['all', 'ancestors', 'nearby']) {
  test(`Share and PNG are anchored above the ${scope} plot filters`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async (value: string) => { document.documentElement.dataset.copiedLink = value; },
      } });
    });
    await page.goto(`/#view=tree&person=tree-proband&scope=${scope}&details=0`);
    const group = page.getByRole('group', { name: 'Plot actions' });
    const share = group.getByRole('button', { name: 'Share', exact: true });
    const png = group.getByRole('button', { name: 'Download PNG', exact: true });
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(1);
    await expect(share).toBeVisible();
    const geometry = await group.evaluate(group => {
      const [png, share] = group.querySelectorAll('button');
      const pngBox = png.getBoundingClientRect(), shareBox = share.getBoundingClientRect();
      const heading = group.closest('.view-heading')!;
      const filters = heading.parentElement!.querySelector('.map-toolbar')!;
      const headingRight = heading.getBoundingClientRect().right - parseFloat(getComputedStyle(heading).paddingRight);
      return {
        aligned: Math.abs(pngBox.top - shareBox.top) < 1,
        sameSize: pngBox.width === shareBox.width && pngBox.height === shareBox.height,
        rightAligned: pngBox.right < shareBox.left && Math.abs(headingRight - shareBox.right) < 1,
        aboveFilters: shareBox.bottom <= filters.getBoundingClientRect().top && !filters.contains(group),
      };
    });
    expect(geometry).toEqual({ aligned: true, sameSize: true, rightAligned: true, aboveFilters: true });
    await expect(png.locator('svg')).toHaveAttribute('width', '15');
    await expect(share.locator('svg')).toHaveAttribute('width', '15');
    await share.click();
    await expect(page.getByRole('status').filter({ hasText: 'Link copied' })).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('data-copied-link', new RegExp(`person=tree-proband&scope=${scope}.*details=0`));
  });
}
