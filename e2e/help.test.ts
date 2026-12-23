import { expect, test, type Page } from '@playwright/test';
import { isReadable, open } from './open.ts';

// The two pages a resident reads before trusting the hub: they open without an account.

const main = (page: Page) => page.getByRole('main');
const footer = (page: Page) => page.getByRole('contentinfo');

test('a resident finds an answer', async ({ page }) => {
	await open(page, '/problems');
	await footer(page).getByRole('link', { name: 'Help' }).click();
	await expect(page).toHaveURL('/help');
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Help');
	await isReadable(page, 'the help');

	// One answer at a time.
	const answer = main(page).getByText('unblock it.');
	await expect(answer).toBeHidden();
	await main(page).getByText('The code doesn’t arrive').click();
	await expect(answer).toBeVisible();
	await main(page).getByText('What does the word under a post mean?').click();
	await expect(main(page).getByText('Someone is on it.')).toBeVisible();
	await expect(answer).toBeHidden();
	await isReadable(page, 'the help, with an answer');

	// What isn't there goes to the team, and that needs an account.
	await main(page).getByRole('link', { name: 'Not here? Ask the team' }).click();
	await expect(page).toHaveURL(/\/sign-in/);
});

test('the address of an answer opens it', async ({ page }) => {
	await open(page, '/help#not-asked');
	await expect(main(page).getByText(/^Someone typed your name/)).toBeInViewport();
});

test('a resident reads what the hub keeps', async ({ page }) => {
	await open(page, '/help');
	await footer(page).getByRole('link', { name: 'Privacy' }).click();
	await expect(page).toHaveURL('/privacy');
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Privacy');
	const row = main(page).getByRole('row').filter({ hasText: 'Crash reports of Aurora Viewer' });
	await expect(row).toContainText('6 months');
	await expect(main(page)).toContainText('a server rented from OVHcloud, in France');
	await expect(main(page).getByRole('link', { name: 'See the code' })).toHaveAttribute(
		'rel',
		/noopener/
	);
	await isReadable(page, 'what the hub keeps');

	for (const [language, title] of [
		['fr', 'Confidentialité'],
		['ja', 'プライバシー']
	] as const) {
		await page
			.context()
			.addCookies([{ name: 'language', value: language, url: new URL(page.url()).origin }]);
		await open(page, '/privacy');
		await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(title);
		await isReadable(page, `what the hub keeps, in ${language}`);
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the answers open too', async ({ page }) => {
		await page.goto('/help');
		await main(page).getByText('Who decides?').click();
		await expect(main(page).getByText(/^People of the Aurora team/)).toBeVisible();
	});
});
