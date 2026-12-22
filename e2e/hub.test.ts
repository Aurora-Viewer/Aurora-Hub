import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Opens a page and waits until its buttons and fields answer. */
async function open(page: Page, address: string) {
	await page.goto(address);
	await page.waitForLoadState('networkidle');
}

test('the home page opens on the problems, the most wanted first', async ({ page }) => {
	await open(page, '/');
	await expect(page).toHaveURL('/problems');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('What’s going on?');
	await expect(page.getByRole('article').first()).toContainText('Inventory window freezes');
});

test('a search follows the typing, keeps every letter and lives in the address', async ({
	page
}) => {
	await open(page, '/problems');
	const field = page.getByRole('searchbox');
	await field.pressSequentially('grey screen', { delay: 40 });
	await expect(page.getByRole('article')).toHaveCount(1);
	await expect(field).toHaveValue('grey screen');
	await expect(field).toBeFocused();
	await expect(page).toHaveURL('/problems?q=grey+screen');
	await expect(page.getByRole('status')).toHaveText('1 problem matches “grey screen”.');

	await page.getByRole('button', { name: 'Clear search' }).click();
	await expect(page).toHaveURL('/problems');
	await expect(page.getByRole('article')).toHaveCount(20);
	await expect(field).toBeFocused();
});

test('going back from a post finds the search again', async ({ page }) => {
	await open(page, '/problems?q=teleport');
	await page.getByRole('link', { name: 'Teleport sometimes ends on a grey screen' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Teleport sometimes');
	await page.goBack();
	await expect(page.getByRole('searchbox')).toHaveValue('teleport');
	await expect(page.getByRole('article')).toHaveCount(1);
});

test('nothing found shows the way to the other list', async ({ page }) => {
	await open(page, '/ideas?q=grey+screen');
	await expect(page.getByText('You may be the first to think of it.')).toBeVisible();
	await page.getByRole('link', { name: 'See 1 match in Problems' }).click();
	await expect(page).toHaveURL('/problems?q=grey+screen');
	await expect(page.getByRole('searchbox')).toHaveValue('grey screen');
	await expect(page.getByRole('article')).toHaveCount(1);
});

test('the sort menu and "Show more" change the list', async ({ page }) => {
	await open(page, '/problems');
	await page.getByRole('link', { name: 'Show more' }).click();
	await expect(page.getByRole('article')).toHaveCount(25);
	await expect(page.getByRole('link', { name: 'Show more' })).toHaveCount(0);

	await page.getByRole('search').getByRole('combobox').selectOption('fixed');
	await expect(page).toHaveURL('/problems?sort=fixed');
	await expect(page.getByRole('article')).toHaveCount(6);
});

test('a visitor who says "Me too" is asked to sign in', async ({ page }) => {
	await open(page, '/problems');
	await page.getByRole('link', { name: 'Sign in to say Me too, 142 residents' }).click();
	await expect(page).toHaveURL('/sign-in');
});

test('the language can be changed, and stays', async ({ page, viewport }) => {
	await open(page, '/problems');
	const phone = (viewport?.width ?? 0) < 1000;
	if (phone) await page.getByRole('button', { name: 'Menu' }).click();
	await page.getByRole('banner').getByRole('combobox').selectOption('fr');
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Que se passe-t-il\u202f?');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await expect(page).toHaveTitle('Problèmes · Aurora Hub');
});

test('the phone menu closes with Escape and gives the focus back', async ({ page, viewport }) => {
	test.skip((viewport?.width ?? 0) >= 1000, 'a desktop has no such menu');
	await open(page, '/problems');
	const menu = page.getByRole('button', { name: 'Menu' });
	await menu.click();
	await expect(menu).toHaveAttribute('aria-expanded', 'true');
	await page.getByRole('banner').getByRole('link', { name: 'Ideas' }).focus();
	await page.keyboard.press('Escape');
	await expect(menu).toHaveAttribute('aria-expanded', 'false');
	await expect(menu).toBeFocused();
});

test('an address that does not exist says so in plain words', async ({ page }) => {
	const response = await page.goto('/problems/999999');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page doesn’t exist.');
});

for (const locale of ['en', 'fr', 'ja']) {
	test(`every page is readable by everyone and fits the screen (${locale})`, async ({
		page,
		context,
		baseURL
	}) => {
		await context.addCookies([{ name: 'language', value: locale, url: baseURL }]);
		for (const address of [
			'/problems',
			'/ideas',
			'/problems?q=grey',
			'/ideas?q=grey+screen',
			'/problems/14',
			'/sign-in',
			'/not-here'
		]) {
			await open(page, address);
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(
				violations.map(({ id, nodes }) => [id, nodes[0]?.html]),
				address
			).toEqual([]);
			const wider = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(wider, `${address} scrolls sideways`).toBe(0);
		}
	});
}
