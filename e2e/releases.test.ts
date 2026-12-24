import { expect, test, type Page } from '@playwright/test';
import { TEAM_ZONE } from '../src/lib/days.ts';
import { another, isPhone, isReadable, lookForNews, nameFor, open, signIn } from './open.ts';

// The next release, from the calendar, and what is planned for it. What GitHub says of it is in
// e2e/alone/releases.test.ts.

test.use({ timezoneId: TEAM_ZONE });

const main = (page: Page) => page.getByRole('main');

test('the team sees when the next release is, and what is planned', async ({ page, browser }) => {
	await signIn(page, nameFor(page, 'qa.release'));
	if (isPhone(page))
		await page.getByRole('banner').locator('[aria-controls="header-sheet"]').click();
	// It says more when a test waits for the QA team.
	else await page.getByRole('banner').getByRole('button', { name: /^Team/ }).click();
	await page.getByRole('banner').getByRole('link', { name: 'Releases' }).click();
	await expect(page).toHaveURL('/releases');

	const next = main(page).getByRole('region', { name: 'Next release' });
	await expect(next).toContainText(/\d+ days? \d+ h/);
	await expect(next).toContainText(/Thursday, .+ · 21:00/);
	const cycle = next.getByRole('list', { name: 'The two weeks before a release' });
	await expect(cycle.getByRole('listitem')).toHaveCount(2);
	await expect(cycle.locator('[aria-current="step"]')).toContainText('Today');

	await main(page).getByRole('link', { name: 'Planned' }).click();
	await expect(page).toHaveURL('/releases?show=planned');
	const planned = main(page).getByRole('link', { name: 'Photo mode: 360° snapshots' });
	await expect(planned).toHaveAttribute('href', /^\/ideas\/\d+$/);
	await isReadable(page, 'what is planned');

	// It leads to the event of the calendar.
	await next.getByRole('link').first().click();
	await expect(page).toHaveURL(/\/calendar\?event=/);
	await expect(
		main(page).getByRole('article', { name: 'Release' }).filter({ visible: true })
	).toBeVisible();

	const community = await another(browser, page, 'community.release');
	expect((await community.goto('/releases'))?.status()).toBe(403);
	await community.context().close();
});

test('the time that is left goes on while the bell looks for news', async ({ page }) => {
	await page.clock.install();
	await signIn(page, nameFor(page, 'qa.clock'));
	await open(page, '/releases');
	const next = main(page).getByRole('region', { name: 'Next release' });
	const read = async () => /\d+ days? \d+ h/.exec((await next.textContent()) ?? '')?.[0] ?? '';
	const first = await read();
	await page.clock.fastForward('02:00:00');
	await expect.poll(read).not.toBe(first);
	const later = await read();
	await lookForNews(page);
	await page.clock.runFor(10_000);
	expect(await read()).toBe(later);
});

test('someone far away reads it on their own clock', async ({ page, browser }) => {
	const context = await browser.newContext({
		viewport: page.viewportSize(),
		timezoneId: 'Asia/Tokyo'
	});
	const far = await context.newPage();
	await signIn(far, nameFor(page, 'developer.tokyo'));
	await open(far, '/releases');
	const next = main(far).getByRole('region', { name: 'Next release' });
	await expect(next).toContainText(/Friday, .+ · 0[45]:00/);
	await expect(next).toContainText(/21:00 in Paris/);
	await context.close();
});

test('it works without JavaScript', async ({ page, browser }) => {
	const plain = await another(browser, page, 'manager.plain', false);
	await plain.goto('/releases?show=planned');
	const next = main(plain).getByRole('region', { name: 'Next release' });
	await expect(next).toContainText(/\d+ days? \d+ h/);
	await expect(next).toContainText('Hours are those of Paris.');
	await expect(main(plain).getByRole('link', { name: 'A quiet mode for events' })).toBeVisible();
	await plain.context().close();
});
