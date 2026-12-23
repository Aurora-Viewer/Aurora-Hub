import { expect, test, type Page } from '@playwright/test';
import { clockAt, plusDays, TEAM_ZONE, weekdayOf } from '../src/lib/days.ts';
import { another, isPhone, isReadable, nameFor, open, signIn } from './open.ts';

// The calendar of the team. Both screens write in the same one: each has its own titles, and none adds
// an event before the made-up one of tomorrow, which the header of everyone shows.

test.use({ timezoneId: TEAM_ZONE });

const NEXT = 'New water, on the grid';
const main = (page: Page) => page.getByRole('main');
const field = (page: Page, name: string) => main(page).getByLabel(name, { exact: true });
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const said = (page: Page, text: string) =>
	expect(main(page).getByRole('status').filter({ hasText: text })).toBeVisible();
const day = (after: number) => plusDays(clockAt(new Date(), TEAM_ZONE).day, after);
const own = (page: Page, title: string) => `${title} (${isPhone(page) ? 'phone' : 'desktop'})`;

/** The days of the list that have this event. */
const lines = (page: Page, title: string) =>
	main(page).getByRole('listitem').filter({ hasText: title });
/** One of them, with its details. */
async function show(page: Page, title: string, turn = 0) {
	await lines(page, title).nth(turn).getByRole('link', { name: title }).click();
	await expect(main(page).getByRole('article', { name: title })).toBeVisible();
	return main(page).getByRole('article', { name: title });
}
const list = (page: Page) => open(page, '/calendar?view=list');

const reminder = async (page: Page) => {
	if (isPhone(page))
		await page.getByRole('banner').locator('[aria-controls="header-sheet"]').click();
	return page.getByRole('link', { name: 'Next event' });
};

test('the team sees the next event on every page, and nobody else', async ({ page, browser }) => {
	await signIn(page, nameFor(page, 'passer'));
	expect(await page.content()).not.toContain(NEXT);

	const developer = await another(browser, page, 'developer');
	await open(developer, '/problems');
	const next = await reminder(developer);
	await expect(next).toContainText(`${NEXT} tomorrow 20:00`);
	await isReadable(developer, 'the header with the next event');
	await next.click();
	await expect(
		main(developer).getByRole('article', { name: NEXT }).filter({ visible: true })
	).toContainText('Bring a boat.');
	await developer.context().close();

	const tester = await another(browser, page, 'tester');
	for (const one of [page, tester]) {
		await open(one, '/problems');
		expect(await one.content()).not.toContain(NEXT);
		expect((await one.goto('/calendar'))?.status()).toBe(403);
	}
	await tester.context().close();
});

test('someone adds an event, changes it and removes it', async ({ page }) => {
	const title = own(page, 'Plan the winter');
	await signIn(page, nameFor(page, 'moderator.plan'));
	await open(page, '/calendar');
	await main(page).getByRole('link', { name: 'Add an event', exact: true }).click();
	await field(page, 'Title').fill(title);
	await main(page).locator('#day').fill(day(6));
	await field(page, 'Time in Paris').fill('');
	await button(page, 'Save').click();
	await expect(main(page).getByRole('alert')).toHaveText('Choose a time.');
	await expect(field(page, 'Time in Paris')).toBeFocused();
	await isReadable(page, 'an event without its time');
	await field(page, 'Time in Paris').fill('18:30');
	await field(page, 'How long').selectOption({ label: '1 h 30' });
	await field(page, 'Details').fill('Bring your ideas.');
	await button(page, 'Save').click();

	// It opens where it is, with who added it.
	const details = main(page).getByRole('article', { name: title }).filter({ visible: true });
	await expect(details).toContainText('18:30 – 20:00');
	await expect(details).toContainText('Bring your ideas.');
	await expect(details).toContainText(`Added by ${nameFor(page, 'moderator.plan')}`);
	await isReadable(page, 'the details of an event');

	await details.getByRole('link', { name: 'Change' }).click();
	await expect(field(page, 'Title')).toHaveValue(title);
	await field(page, 'The whole day').check();
	await expect(field(page, 'Time in Paris')).toBeHidden();
	await field(page, 'Last day').fill(day(7));
	await button(page, 'Save').click();
	await expect(details).toContainText('–');
	await expect(details).not.toContainText('18:30');

	await details.getByRole('button', { name: 'Remove' }).click();
	await said(page, 'Removed.');
	await expect(details).toHaveCount(0);
	await button(page, 'Undo').click();
	await said(page, 'It’s back.');
	await list(page);
	await expect(lines(page, title)).toHaveCount(1);
});

test('an event that comes back asks how much of it changes', async ({ page }) => {
	const title = own(page, 'Look at the crashes');
	await signIn(page, nameFor(page, 'qa.again'));
	const first = day(3);
	await open(page, `/calendar/event?day=${first}&kind=test`);
	await field(page, 'Title').fill(title);
	await field(page, 'Repeat').selectOption({ label: 'Another rhythm' });
	await field(page, 'End').selectOption({ label: 'A number of times' });
	await field(page, 'How many times').fill('5');
	const weekday = weekdayOf(first);
	for (const one of [weekday, (weekday % 7) + 1])
		await main(page)
			.locator(`[name="weekday"][value="${String(one)}"]`)
			.check({ force: true });
	const dates = page.getByRole('complementary', { name: 'When it is' });
	await expect(dates).toContainText(/Every week on .+ and .+, 5 times/);
	await expect(dates.getByRole('listitem')).toHaveCount(5);
	await isReadable(page, 'an event that comes back');
	await button(page, 'Save').click();
	await page.waitForURL(/\/calendar\?event=/);

	await list(page);
	await expect(lines(page, title)).toHaveCount(5);
	await (await show(page, title, 1)).getByRole('link', { name: 'Remove' }).click();
	const asked = main(page).getByRole('group', { name: 'Remove which ones?' });
	await expect(asked).toBeFocused();
	await isReadable(page, 'how much of an event to remove');
	await asked.getByRole('button', { name: 'Only this one' }).click();
	await said(page, 'Removed.');
	await expect(lines(page, title)).toHaveCount(4);
	await button(page, 'Undo').click();
	await expect(lines(page, title)).toHaveCount(5);

	// One of them has another title from now on.
	await (await show(page, title, 1)).getByRole('link', { name: 'Change' }).click();
	await main(page).getByRole('link', { name: 'Only this one' }).click();
	await expect(main(page)).toContainText('Only this one changes.');
	await expect(field(page, 'Repeat')).toHaveCount(0);
	const alone = own(page, 'Look at one crash');
	await field(page, 'Title').fill(alone);
	await button(page, 'Save').click();
	await page.waitForURL(/\/calendar\?event=/);
	await list(page);
	await expect(lines(page, title)).toHaveCount(4);
	await expect(lines(page, alone)).toHaveCount(1);

	// The last two go.
	await (await show(page, title, 2)).getByRole('link', { name: 'Remove' }).click();
	await main(page).getByRole('button', { name: 'This and the following' }).click();
	await expect(lines(page, title)).toHaveCount(2);
	await (await show(page, title, 0)).getByRole('link', { name: 'Remove' }).click();
	await main(page).getByRole('button', { name: 'All of them' }).click();
	await expect(lines(page, title)).toHaveCount(0);
});

test('one changes their own events, and the project manager those of everyone', async ({
	page,
	browser
}) => {
	await signIn(page, nameFor(page, 'community'));
	await list(page);
	await expect((await show(page, NEXT)).getByRole('link', { name: 'Change' })).toHaveCount(0);
	const address = new URL(page.url()).searchParams.get('event') ?? '';
	expect((await page.goto(`/calendar/event?event=${address}&which=all`))?.status()).toBe(404);

	const manager = await another(browser, page, 'manager');
	await list(manager);
	await expect((await show(manager, NEXT)).getByRole('link', { name: 'Change' })).toBeVisible();
	await manager.context().close();
});

test('a private link shows the calendar in another app', async ({ page, request }) => {
	await signIn(page, nameFor(page, 'moderator.link'));
	await open(page, '/calendar');
	await button(page, 'Make my link').click();
	const link = await field(page, 'Your private link').inputValue();
	expect(link).toMatch(/^http:\/\/localhost:\d+\/calendar\/[\w-]{43}\.ics$/);
	await isReadable(page, 'the private link');
	const read = await request.get(link);
	expect(read.headers()['content-type']).toContain('text/calendar');
	expect(await read.text()).toContain('SUMMARY:New water\\, on the grid');

	// The hub does not show it again, and a new one stops the old one.
	await open(page, '/calendar');
	await expect(field(page, 'Your private link')).toHaveCount(0);
	await button(page, 'Make a new link').click();
	await expect(field(page, 'Your private link')).not.toHaveValue(link);
	const renewed = await field(page, 'Your private link').inputValue();
	expect((await request.get(link)).status()).toBe(404);
	expect((await request.get(renewed)).status()).toBe(200);
	await button(page, 'Stop it').click();
	await said(page, 'The link does not work any more.');
	expect((await request.get(renewed)).status()).toBe(404);
});

test('each person reads the hours of their own clock', async ({ page, browser }) => {
	const context = await browser.newContext({
		viewport: page.viewportSize(),
		timezoneId: 'America/New_York'
	});
	const far = await context.newPage();
	await signIn(far, nameFor(page, 'developer.far'));
	await list(far);
	await expect(main(far)).toContainText('Hours are those of New York.');
	const details = await show(far, NEXT);
	await expect(details).toContainText('14:00 – 15:30');
	await expect(details).toContainText('20:00 in Paris');
	await open(far, '/calendar/event');
	await expect(field(far, 'Time zone')).toHaveValue(TEAM_ZONE);
	await field(far, 'Time').fill('21:00');
	await expect(main(far)).toContainText(/For you in New York: .+ 15:00/);
	await context.close();
});

test('it works without JavaScript', async ({ page, browser }) => {
	const title = own(page, 'Without scripts');
	const plain = await another(browser, page, 'qa', false);
	await plain.goto('/calendar?view=list');
	await expect(main(plain)).toContainText('Hours are those of Paris.');
	await plain.goto('/calendar/event');
	await field(plain, 'Title').fill(title);
	await main(plain).locator('#day').fill(day(5));
	await field(plain, 'Time in Paris').fill('17:00');
	await expect(field(plain, 'How many times')).toBeHidden();
	await button(plain, 'Save').click();
	const details = main(plain).getByRole('article', { name: title }).filter({ visible: true });
	await expect(details).toContainText('17:00 – 18:00');
	await details.getByRole('button', { name: 'Remove' }).click();
	await said(plain, 'Removed.');
	await button(plain, 'Undo').click();
	await said(plain, 'It’s back.');
	await plain.context().close();
});
