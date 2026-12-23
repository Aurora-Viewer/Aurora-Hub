import { expect, test, type Page } from '@playwright/test';
import { clockAt, plusDays, TEAM_ZONE } from '../../src/lib/days.ts';
import { isReadable, open, signIn } from '../open.ts';

// What everyone sees of the next release: the connection to GitHub, and the only releases there are.

test.use({ timezoneId: TEAM_ZONE });
test.describe.configure({ mode: 'serial' });

const main = (page: Page) => page.getByRole('main');
const lines = (page: Page) => main(page).locator('ul').getByRole('listitem');

test('it lists the pull requests of GitHub', async ({ page }) => {
	await signIn(page, 'founder.releases');
	await open(page, '/releases');
	await expect(main(page)).toContainText('The hub isn’t connected to GitHub yet.');

	await open(page, '/settings');
	await main(page).getByRole('button', { name: 'Connect GitHub' }).click();
	await page.waitForURL(/github=connected/);
	await page.waitForLoadState('networkidle');
	await open(page, '/releases');
	const next = main(page).getByRole('region', { name: 'Next release' });
	await expect(next.getByRole('link', { name: '1.4', exact: true })).toHaveAttribute(
		'href',
		/^https:\/\/github\.com\//
	);
	const merged = main(page).getByRole('link', { name: 'Draw hair without flicker behind glass' });
	await expect(merged.first()).toHaveAttribute('href', /\/pull\/\d+$/);
	await isReadable(page, 'what was merged');

	await main(page).getByRole('link', { name: 'In review 213' }).click();
	await expect(page).toHaveURL('/releases?show=review');
	await expect(lines(page)).toHaveCount(20);
	await main(page).getByRole('link', { name: 'Show more' }).click();
	await expect(lines(page)).toHaveCount(40);
	await expect(main(page).getByRole('link', { name: 'See all on GitHub' })).toHaveAttribute(
		'href',
		/\/pulls\?q=is%3Apr%20is%3Aopen/
	);

	await open(page, '/settings');
	await main(page).getByRole('button', { name: 'Disconnect GitHub' }).click();
	await main(page).getByRole('button', { name: 'Yes, disconnect' }).click();
	await expect(main(page)).toContainText('Disconnected.');
});

test('without a release in the calendar, it proposes one', async ({ page }) => {
	await signIn(page, 'manager.releases');
	await open(page, '/releases');
	const next = main(page).getByRole('region', { name: 'Next release' });
	await next.getByRole('link').first().click();
	await main(page)
		.getByRole('article', { name: 'Release' })
		.filter({ visible: true })
		.getByRole('link', { name: 'Remove' })
		.click();
	await main(page).getByRole('button', { name: 'All of them' }).click();
	await expect(main(page)).toContainText('Removed.');

	await open(page, '/releases');
	await expect(main(page)).toContainText('No release is planned.');
	await isReadable(page, 'no release in the calendar');
	await main(page).getByRole('link', { name: 'Plan the next release' }).click();

	// Already filled in: a Thursday at 21:00, every two weeks, with a week for the fixes before it.
	await expect(main(page).getByRole('radio', { name: 'Release', exact: true })).toBeChecked();
	const today = clockAt(new Date(), TEAM_ZONE).day;
	const day = await main(page).locator('#day').inputValue();
	expect(day > plusDays(today, 7) && day <= plusDays(today, 14)).toBe(true);
	await expect(main(page).getByLabel('Time in Paris', { exact: true })).toHaveValue('21:00');
	await expect(page.getByRole('complementary', { name: 'When it is' })).toContainText(
		'Every 2 weeks on Thursday'
	);
	await main(page).getByRole('button', { name: 'Save', exact: true }).click();
	await page.waitForURL(/\/calendar\?event=/);
	await open(page, '/releases');
	await expect(next).toContainText(/(7|8|9|1\d) days \d+ h/);
});

test('the bugfix freeze starts by itself before a release', async ({ page }) => {
	await signIn(page, 'founder.week');
	const strip = page.getByRole('complementary', { name: 'Bugfix freeze' });
	const every = main(page).getByRole('switch', { name: 'Freeze before each release' });
	// The next release is more than a week away: nothing starts yet.
	await open(page, '/settings');
	await expect(every).toHaveAttribute('aria-checked', 'false');
	await every.click();
	await expect(every).toHaveAttribute('aria-checked', 'true');
	await expect(strip).toHaveCount(0);
	await every.click();
	await expect(every).toHaveAttribute('aria-checked', 'false');

	const soon = plusDays(clockAt(new Date(), TEAM_ZONE).day, 3);
	await open(page, `/calendar/event?kind=release&day=${soon}`);
	await main(page).getByLabel('Repeat', { exact: true }).selectOption({ label: 'Never' });
	await main(page).getByRole('button', { name: 'Save', exact: true }).click();
	await page.waitForURL(/\/calendar\?event=/);
	await open(page, '/settings');
	await every.click();
	await expect(strip).toContainText(/until .+: only fix or performance\./);
	await isReadable(page, 'the settings, with a freeze that started by itself');
	await open(page, '/settings/activity');
	const log = main(page).getByRole('listitem');
	await expect(log.filter({ hasText: 'Turned on the bugfix freeze until' }).first()).toContainText(
		'The hub'
	);

	await strip.getByRole('button', { name: 'End it' }).click();
	await expect(strip).toContainText('The bugfix freeze is over.');
	await open(page, '/settings');
	await every.click();
	await expect(every).toHaveAttribute('aria-checked', 'false');
	await expect(strip).toHaveCount(0);
});
