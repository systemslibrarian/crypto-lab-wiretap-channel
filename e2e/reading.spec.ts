import { expect, test } from '@playwright/test';
import { boot } from './gate';

const dois = [
  '10.1002/j.1538-7305.1949.tb00928.x',
  '10.1002/j.1538-7305.1975.tb02040.x',
  '10.1109/tit.1978.1055892',
  '10.1007/3-540-39757-4_5',
  '10.1109/18.256484',
  '10.1007/3-540-48285-7_35',
  '10.1109/18.476316',
  '10.1016/j.tcs.2014.05.025',
  '10.1103/PhysRevLett.85.441',
];

test('Further reading is initially visible outside main with pinned links in order', async ({ page }) => {
  await boot(page, 'dark');
  const section = page.locator('#further-reading');
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  expect(await section.evaluate((node) => node.closest('main'))).toBeNull();
  await expect(section.locator('li')).toHaveCount(9);
  const links = section.locator('a[href^="https://doi.org/"]');
  await expect(links).toHaveCount(dois.length);
  expect(await links.evaluateAll((nodes) => nodes.map((node) => ({ text: node.textContent, href: (node as HTMLAnchorElement).href })))).toEqual(
    dois.map((doi) => ({ text: `doi:${doi}`, href: `https://doi.org/${doi}` })),
  );

  await page.getByRole('tab', { name: 'Challenge', exact: true }).click();
  await expect(page.locator('#challenge')).toBeVisible();
  await expect(section).toBeVisible();
});
