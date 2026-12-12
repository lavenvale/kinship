import { expect, test } from '@playwright/test';
import { timelineCategory } from '../src/timelineCategories.ts';

test('primary observations, not incidental facts, control timeline categories', () => {
  expect(timelineCategory('timeline:a', 'Carlton census transcription lists a farmer who married.')).toBe('residence');
  expect(timelineCategory('timeline:b', 'Buried in Carlton Cemetery.')).toBe('death');
  expect(timelineCategory('timeline:c', 'Born in Gorham.')).toBe('birth');
  expect(timelineCategory('travel:d', 'Leg inferred between known places.')).toBe('travel');
  expect(timelineCategory('timeline:e', 'Daughter named in an obituary.')).toBe('other');
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`event types can be combined, shared and reset at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/#view=timeline');
    const cards = page.locator('.history-event');
    const birth = cards.filter({ has: page.locator('.timeline-category-label[data-event-category="birth"] svg') });
    const death = cards.filter({ has: page.locator('.timeline-category-label[data-event-category="death"] svg') });
    const other = cards.filter({ has: page.locator('.timeline-category-label[data-event-category="other"] svg') });
    await expect(birth.first().getByText('Birth and baptism', { exact: true })).toBeAttached();
    await expect(death.first().getByText('Death and burial', { exact: true })).toBeAttached();
    await expect(other.first().getByText('Other / unknown', { exact: true })).toBeAttached();
    await expect(birth.first()).toHaveCSS('background-color', 'rgb(239, 245, 238)');
    await expect(death.first()).toHaveCSS('background-color', 'rgb(240, 238, 245)');
    await page.locator('.timeline-category-filter > summary').click();
    const dropdown = page.getByRole('group', { name: 'Include event types' });
    await dropdown.getByRole('button', { name: 'Hide all types' }).click();
    await expect(cards).toHaveCount(0);
    await expect(page.getByText('No observations match the selected event types.', { exact: false })).toBeVisible();
    await dropdown.getByRole('checkbox', { name: 'Birth and baptism' }).check();
    await dropdown.getByRole('checkbox', { name: 'Death and burial' }).check();
    await expect(cards.first()).toBeAttached();
    await expect(page.locator('.history-event:not([data-event-category="birth"], [data-event-category="death"])')).toHaveCount(0);
    await expect(page).toHaveURL(/hide-events=/);
    await page.reload();
    await expect(birth.first()).toBeAttached();
    await expect(death.first()).toBeAttached();
    await expect(other).toHaveCount(0);
    await page.locator('.timeline-category-filter > summary').click();
    await dropdown.getByRole('button', { name: 'Show all types' }).click();
    await expect(other.first()).toBeAttached();
    await expect(page).not.toHaveURL(/hide-events=/);
  });
}

test('evidence and origin marks keep accessible meaning without text badges', async ({ page }) => {
  await page.goto('/#view=timeline');
  const status = page.locator('.history-event .history-status');
  const inferred = status.getByRole('img', { name: 'Evidence: inferred', exact: true }).first();
  const register = status.getByRole('img', { name: 'Evidence: register', exact: true }).first();
  const lifespan = status.getByRole('img', { name: 'Record type: Lifespan register', exact: true }).first();
  const timeline = status.getByRole('img', { name: 'Record type: Timeline record', exact: true }).first();
  await expect(inferred).toHaveAttribute('title', 'Evidence: inferred');
  await expect(register).toHaveAttribute('title', 'Evidence: register');
  await expect(lifespan.locator('svg')).toBeAttached();
  await expect(timeline.locator('svg')).toBeAttached();
  await expect(status.locator('.evidence-tag, small')).toHaveCount(0);
  await expect(inferred).toHaveText('');
  await expect(lifespan).toHaveText('');
  await expect(page.locator('.history-event .source-chips a').first()).toHaveAttribute('href', /anchor=source-/);
});

test('a blank timeline click clears only the selected observation and keeps scroll', async ({ page, hasTouch }) => {
  await page.goto('/#view=timeline&person=sarah-collier&scope=all&q=Sarah+Collier&hide-events=other&event=lifespan%3Asarah-collier%3Adeath_year');
  const selected = page.locator('.history-event.selected-event');
  await expect(selected).toContainText('Death at Carlton, New York');
  await selected.getByText('Additional source observations (1)', { exact: true }).click();
  await expect(selected).toHaveCount(1);
  const reader = page.locator('.history-reader');
  if (hasTouch) await reader.evaluate(node => { node.scrollTop = 0; });
  const previous = await reader.evaluate(node => node.scrollTop);
  const blank = await reader.evaluate((node, touch) => {
    const box = node.getBoundingClientRect();
    const controls = touch ? [...node.querySelectorAll('a, button, input, select, textarea, label, summary')]
      .map(control => control.getBoundingClientRect()) : [];
    for (let y = Math.max(0, box.top) + 12; y < Math.min(innerHeight, box.bottom); y += 12) {
      for (let x = box.left + 12; x < box.right; x += 12) {
        // Chromium can retarget a phone tap to a nearby year or evidence link.
        if (controls.some(control => control.width > 0 && control.height > 0 &&
          x > control.left - 32 && x < control.right + 32 && y > control.top - 32 && y < control.bottom + 32)) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit && node.contains(hit) &&
          !hit.closest('.history-year-label, .history-event, a, button, input, select, textarea, label, summary')) return { x, y };
      }
    }
    return null;
  }, hasTouch);
  expect(blank).not.toBeNull();
  if (hasTouch) await page.touchscreen.tap(blank!.x, blank!.y);
  else await page.mouse.click(blank!.x, blank!.y);
  await expect(selected).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&#]event=/);
  const params = new URL(page.url()).hash;
  for (const retained of ['person=sarah-collier', 'scope=all', 'q=Sarah+Collier', 'hide-events=other']) {
    expect(params).toContain(retained);
  }
  expect(await reader.evaluate(node => node.scrollTop)).toBe(previous);
});
