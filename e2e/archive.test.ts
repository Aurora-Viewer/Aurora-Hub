import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { ArchivedEntry } from '../src/lib/archive.ts';
import { another, isPhone, isReadable, nameFor, open, signIn, write } from './open.ts';

// The archive of the old tasks: src/lib/server/db/made-up-archive.ts has those of these tests. Each test
// takes out entries of its own, one on a computer and another on a phone.

const main = (page: Page) => page.getByRole('main');
const line = (page: Page, number: number) =>
	main(page)
		.getByRole('article')
		.filter({ hasText: `AV-${String(number)}` });
const said = (page: Page) => main(page).getByRole('status');
const undo = (page: Page) => main(page).getByRole('button', { name: 'Undo' });
const search = (page: Page) => main(page).getByRole('searchbox', { name: 'Search the archive' });

test('a developer finds an entry, takes it out and puts it back', async ({ page }) => {
	const number = isPhone(page) ? 80_004 : 80_005;
	const name = `AV-${String(number)}`;
	await signIn(page, nameFor(page, 'developer.finds'));
	await open(page, '/tasks');
	await main(page).getByRole('link', { name: 'Archive' }).click();
	await expect(main(page).getByText(/^\d+ left$/)).toBeVisible();
	await isReadable(page, 'the archive');
	await search(page).fill(name.toLowerCase());
	await expect(main(page).getByRole('article')).toHaveCount(1);
	await expect(main(page).getByText('1 found')).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`q=av-${String(number)}`));

	await line(page, number).getByRole('button', { name: 'It’s done' }).click();
	await expect(said(page)).toContainText(`${name} is out of the archive.`);
	await expect(line(page, number)).toHaveCount(0);
	// It is said once: not in the list of what left before.
	await expect(undo(page)).toHaveCount(1);
	await expect(undo(page)).toBeFocused();
	await undo(page).click();
	await expect(said(page)).toContainText(`${name} is back in the archive.`);
	await expect(line(page, number)).toHaveCount(1);
});

test('what left within the hour is on top, and its page says that it is done', async ({ page }) => {
	const number = isPhone(page) ? 80_006 : 80_007;
	const name = `AV-${String(number)}`;
	await signIn(page, nameFor(page, 'developer.returns'));
	await open(page, `/tasks/archive/${String(number)}`);
	const title = (await main(page).getByRole('heading', { level: 1 }).textContent()) ?? '';
	await isReadable(page, 'an entry of the archive');
	await main(page).getByRole('button', { name: 'It’s done' }).click();
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(`${name} is done`);
	await expect(undo(page)).toBeFocused();
	await isReadable(page, 'an entry that is done');

	await main(page).getByRole('link', { name: 'Archive' }).click();
	const top = main(page).getByRole('region', { name: 'Taken out in the last hour' });
	await expect(top).toContainText(title);
	await isReadable(page, 'the archive, with what just left');
	await top.getByRole('button', { name: 'Undo' }).click();
	await expect(said(page)).toContainText(`${name} is back in the archive.`);
	await expect(top).toHaveCount(0);
	await open(page, `/tasks/archive/${String(number)}`);
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(title);
});

test('the second one who says that it is done is told', async ({ page, browser }) => {
	const number = isPhone(page) ? 80_008 : 80_009;
	await signIn(page, nameFor(page, 'developer.slow'));
	await open(page, `/tasks/archive?q=${String(number)}`);
	const quick = await another(browser, page, 'developer.quick');
	await open(quick, `/tasks/archive?q=${String(number)}`);
	await line(quick, number).getByRole('button', { name: 'It’s done' }).click();
	await expect(said(quick)).toContainText('is out of the archive.');
	await line(page, number).getByRole('button', { name: 'It’s done' }).click();
	await expect(main(page).getByRole('alert')).toContainText('Someone already took it out.');
	await expect(line(page, number)).toHaveCount(0);
	// It is not theirs to put back.
	await open(page, `/tasks/archive/${String(number)}`);
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(
		`AV-${String(number)} is done`
	);
	await expect(undo(page)).toHaveCount(0);
});

test('the menu shows a column, a label or an epic, and the address keeps it', async ({ page }) => {
	await signIn(page, nameFor(page, 'developer.sorts'));
	await open(page, '/tasks/archive');
	const menu = main(page).getByRole('combobox', { name: 'Show' });
	await menu.selectOption('epic:Photos worth sharing');
	await expect(main(page).getByRole('article')).toHaveCount(2);
	await expect(page).toHaveURL(/only=epic/);
	await open(page, page.url());
	await expect(menu).toHaveValue('epic:Photos worth sharing');
	await menu.selectOption('label:docs');
	await expect(line(page, 80_003)).toHaveCount(1);
	await search(page).fill('zeppelin');
	await expect(main(page)).toContainText('No task found');
	await isReadable(page, 'an archive where nothing was found');
	await main(page).getByRole('link', { name: 'Show all tasks' }).click();
	await expect(main(page).getByRole('article')).toHaveCount(20);
	await main(page).getByRole('link', { name: 'Show more' }).click();
	await expect.poll(() => main(page).getByRole('article').count()).toBeGreaterThan(20);
});

test('its number in a task leads to the entry', async ({ page }) => {
	const title = isPhone(page) ? 'Read the old map' : 'Read the old letters';
	await signIn(page, nameFor(page, 'developer.follows'));
	await open(page, '/tasks');
	await main(page).getByRole('textbox', { name: 'Write a new task' }).fill(title);
	await page.keyboard.press('Enter');
	await main(page).getByRole('link', { name: 'Open it' }).click();
	await expect(main(page).getByRole('heading', { level: 1, name: title })).toBeVisible();
	await page.waitForLoadState('networkidle');
	const address = page.url();
	await main(page).getByRole('link', { name: 'Change the title or the text' }).click();
	await write(
		main(page).getByRole('textbox', { name: 'Details' }),
		'What is left of AV-80001, not of AV-1.'
	);
	await main(page).getByRole('button', { name: 'Save' }).click();
	await expect(main(page)).toContainText('What is left of AV-80001, not of AV-1.');
	await expect(main(page).getByRole('link', { name: /^AV-/ })).toHaveCount(1);
	await isReadable(page, 'a task with the number of an entry');
	await main(page).getByRole('link', { name: 'AV-80001' }).click();
	await expect(page).toHaveURL('/tasks/archive/80001');
	await expect(main(page)).toContainText('Faster arrivals');
	await page.goBack();
	await expect(page).toHaveURL(address);
});

test('an entry says all that it had, and leads to those it is linked to', async ({ page }) => {
	await signIn(page, nameFor(page, 'developer.reads'));
	await open(page, '/tasks/archive/80001');
	await expect(main(page)).toContainText('Faster arrivals');
	await expect(main(page)).toContainText('Urgent');
	await expect(main(page)).toContainText('Tried with 40 avatars around');
	await expect(main(page)).toContainText('The team');
	await expect(main(page)).toContainText('AV-79530, not in the archive');
	await expect(main(page)).toContainText('write a new task that says AV-80001');
	await isReadable(page, 'an entry with comments');
	await main(page)
		.getByRole('link', { name: /^AV-80002/ })
		.click();
	await expect(main(page).getByRole('heading', { level: 1 })).toContainText('Show how far');
});

test('the menu still says what it shows once the last one of it is done', async ({ page }) => {
	const [number, label] = isPhone(page) ? [80_024, 'network'] : [80_018, 'audio-voice'];
	await signIn(page, nameFor(page, 'developer.lasts'));
	await open(page, `/tasks/archive?only=label:${label}`);
	const menu = main(page).getByRole('combobox', { name: 'Show' });
	await expect(menu).toHaveValue(`label:${label}`);
	await line(page, number).getByRole('button', { name: 'It’s done' }).click();
	await expect(said(page)).toContainText('is out of the archive.');
	await expect(menu).toHaveValue(`label:${label}`);
	await undo(page).click();
	await expect(line(page, number)).toHaveCount(1);
});

test('what went wrong with an entry is not said of the next one', async ({ page }) => {
	await signIn(page, nameFor(page, 'developer.offline'));
	await open(page, '/tasks/archive/80001');
	await page.route('**/tasks/archive/80001?/done', (route) => route.abort());
	await main(page).getByRole('button', { name: 'It’s done' }).click();
	await expect(main(page).getByRole('alert')).toBeVisible();
	await main(page)
		.getByRole('link', { name: /^AV-80002/ })
		.click();
	await expect(main(page).getByRole('heading', { level: 1 })).toContainText('Show how far');
	await expect(main(page).getByRole('alert')).toHaveCount(0);
});

test('a very long entry shows whole, as text', async ({ page }) => {
	await signIn(page, nameFor(page, 'developer.patient'));
	await open(page, '/tasks/archive/80003');
	await expect(main(page)).toContainText('<script>alert(1)</script>');
	await expect(main(page)).toContainText('Evening 120:');
	await isReadable(page, 'a very long entry');
});

test('an entry that never came says so', async ({ page }) => {
	await signIn(page, nameFor(page, 'developer.lost'));
	expect((await page.goto('/tasks/archive/99999'))?.status()).toBe(200);
	await expect(main(page)).toContainText('AV-99999 is not in the archive');
	await isReadable(page, 'an entry that never came');
});

test('it works without JavaScript', async ({ page, browser }) => {
	const number = isPhone(page) ? 80_010 : 80_011;
	await signIn(page, nameFor(page, 'developer.plain'));
	const plain = await browser.newContext({
		storageState: await page.context().storageState(),
		javaScriptEnabled: false,
		viewport: page.viewportSize()
	});
	const without = await plain.newPage();
	await without.goto(`/tasks/archive?q=${String(number)}`);
	await line(without, number).getByRole('button', { name: 'It’s done' }).click();
	await expect(said(without)).toContainText(`AV-${String(number)} is out of the archive.`);
	await undo(without).click();
	await expect(said(without)).toContainText('is back in the archive.');
	await plain.close();
});

test('nobody else gets anything of it', async ({ page, browser }) => {
	await open(page, '/tasks/archive');
	await expect(page).toHaveURL('/sign-in?to=%2Ftasks%2Farchive');
	await signIn(page, nameFor(page, 'florist.archive'));
	const moderator = await another(browser, page, 'moderator.archive');
	const headers = { origin: new URL(page.url()).origin };
	for (const someone of [page, moderator]) {
		for (const address of ['/tasks/archive', '/tasks/archive/80001', '/tasks/archive/99999'])
			expect((await someone.request.get(address)).status(), address).toBe(403);
		for (const where of ['/tasks/archive?/done', '/tasks/archive/80001?/done'])
			expect(
				(await someone.request.post(where, { form: { entry: '80001' }, headers })).status(),
				where
			).toBe(403);
	}
});

test('a founder brings the old list from a file, and again', async ({ page, browser }, info) => {
	const first = isPhone(page) ? 94_011 : 94_001;
	const entry = (number: number, title: string): ArchivedEntry => ({
		number,
		title,
		body: 'From the old list.',
		column: 'todo',
		priority: null,
		labels: [],
		epic: null,
		links: [],
		comments: [],
		at: '2026-10-05T12:00:00.000Z'
	});
	const entries = [
		entry(first, 'Knit a sail'),
		entry(first + 1, 'Knit a flag'),
		{ number: first + 2 }
	];
	const [list, other] = [info.outputPath('archive.json'), info.outputPath('other.json')];
	await writeFile(list, JSON.stringify({ entries }));
	await writeFile(other, '{"posts":[]}');
	const choose = (path: string) => page.locator('input[type="file"]').setInputFiles(path);

	await signIn(page, nameFor(page, 'founder.brings'));
	await open(page, '/settings');
	await main(page).getByRole('link', { name: 'Bring it' }).click();
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('The old task list');
	await page.waitForLoadState('networkidle');
	await isReadable(page, 'the page of the old list');
	await choose(other);
	await expect(main(page).getByRole('alert')).toContainText('This is not the file of the script');
	await choose(list);
	await expect(main(page)).toContainText('2 tasks in this file');
	await expect(main(page)).toContainText('To do');
	await isReadable(page, 'the old list, once it is chosen');
	await main(page).getByRole('button', { name: 'Bring them' }).click();
	await expect(said(page)).toContainText('2 tasks came.');
	await expect(main(page)).toContainText(`AV-${String(first + 2)}`);
	await isReadable(page, 'the old list, once it came');

	await choose(list);
	await main(page).getByRole('button', { name: 'Bring them' }).click();
	await expect(said(page)).toContainText('Nothing new: they were all here.');
	await main(page).getByRole('link', { name: 'See the archive' }).click();
	await search(page).fill(String(first));
	await expect(line(page, first)).toContainText('Knit a sail');

	const manager = await another(browser, page, 'manager.brings');
	expect((await manager.goto('/settings/archive'))?.status()).toBe(403);
});
