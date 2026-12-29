import { readFileSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { another, askCode, CODE, isPhone, isReadable, nameFor, open, signIn } from './open.ts';

// The crashes of the viewer. Each test sends reports of its own, that each screen finds by their place
// in the code.

const EXAMPLE = readFileSync('src/lib/server/crashes/example.txt', 'utf8');

const main = (page: Page) => page.getByRole('main');
const line = (page: Page, words: string) =>
	main(page)
		.getByRole('listitem')
		.filter({ has: page.getByRole('heading', { level: 3 }), hasText: words });
const said = (page: Page, text: string) =>
	expect(main(page).getByRole('status').filter({ hasText: text })).toHaveCount(1);

/** A place in the code that no other test and no other screen has. */
const placeFor = (page: Page, digits: string) => `${digits}${isPhone(page) ? 'aa' : 'dd'}0`;

/** A report of a crash at this place, in this version, after so many seconds. */
const crashAt = (place: string, version = '0.9.17', seconds = 100) =>
	EXAMPLE.replace('0x1b2c3d4', `0x${place}`)
		.replace('| Version | 0.9.17 |', `| Version | ${version} |`)
		.replace('1843 s', `${String(seconds)} s`);

const send = (request: APIRequestContext, data: string, type = 'text/markdown') =>
	request.post('/crash-report', { headers: { 'content-type': type }, data });

async function find(page: Page, place: string) {
	await open(page, `/crashes?q=${place}`);
	await expect(line(page, place)).toHaveCount(1);
	return line(page, place);
}

test('a crash report arrives, and a developer reads it', async ({ page, request }) => {
	const place = placeFor(page, '1a');
	// Nobody signs in to send one. The same one twice is one.
	const first = await send(request, crashAt(place));
	expect(first.status()).toBe(200);
	const answer = (await first.json()) as { received: number };
	expect(Object.keys(answer)).toEqual(['received']);
	expect(first.headers()['set-cookie']).toBeUndefined();
	expect(await (await send(request, crashAt(place))).json()).toEqual(answer);

	// What the viewer never writes is not kept.
	const extra = '| Note | Written by crimson.example in C:\\Users\\crimson |\n| Version |';
	const more = crashAt(place, '0.9.16', 200).replace('| Version |', extra);
	expect((await send(request, more)).status()).toBe(200);

	expect((await send(request, crashAt(place), 'text/plain')).status()).toBe(415);
	expect((await send(request, 'Hello')).status()).toBe(400);
	expect((await send(request, crashAt(place).padEnd(70_000))).status()).toBe(413);
	expect((await request.get('/crash-report')).status()).toBe(405);

	await signIn(page, nameFor(page, 'developer.crash'));
	if (isPhone(page)) await page.getByRole('button', { name: /^Menu/ }).click();
	else await page.getByRole('button', { name: /^Team/ }).hover();
	await page.getByRole('banner').getByRole('link', { name: 'Crashes' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Crashes');
	await page.waitForLoadState('networkidle');
	await isReadable(page, 'the crashes');
	const all = main(page).getByRole('region', { name: 'All crashes' });
	for (const title of ['Aurora version', 'Graphics card', 'System'])
		await expect(all.getByRole('heading', { name: title })).toBeVisible();
	await expect(all.getByRole('listitem').filter({ hasText: 'Windows 11' })).toHaveText(/\d+/);

	await main(page).getByRole('searchbox').fill(place);
	const mine = line(page, place);
	await expect(main(page).getByRole('heading', { level: 3 }).filter({ hasText: '·' })).toHaveCount(
		1
	);
	await expect(mine).toContainText('2 reports');
	await expect(mine).toContainText('2 versions');
	const version = main(page).getByRole('combobox', { name: 'Version' });
	await version.selectOption('0.9.16');
	await expect(mine).toContainText('1 report in 0.9.16');
	await version.selectOption({ index: 0 });
	await expect(mine).toContainText('2 reports');

	await mine.getByRole('link').click();
	await expect(page).toHaveURL(/group=\d+/);
	await expect(mine).toContainText('What these reports have in common');
	await expect(mine.getByRole('listitem').filter({ hasText: 'AMD' })).toContainText('2');
	const newest = mine.locator('details').first();
	await newest.locator('summary').click();
	await expect(newest.locator('pre').first()).toContainText(`00 aurora_viewer+0x${place}`);
	await expect(main(page)).not.toContainText('crimson');
	await isReadable(page, 'a crash with a report');

	// One step back closes it.
	await page.goBack();
	await expect(mine).not.toContainText('What these reports have in common');
});

test('a developer decides about a crash, and it comes back by itself', async ({
	page,
	browser,
	request
}) => {
	const place = placeFor(page, '2b');
	const title = isPhone(page) ? 'The minimap folds' : 'The camera folds';
	await send(request, crashAt(place));
	const developer = nameFor(page, 'developer.fixes');
	await signIn(page, developer);
	await (await find(page, place)).getByRole('link').first().click();
	const mine = main(page)
		.getByRole('listitem')
		.filter({ has: page.locator('.decisions') });
	await expect(page).toHaveURL(/group=\d+/);
	const id = new URL(page.url()).searchParams.get('group') ?? '';

	// A title, then the problem it is about.
	await mine.getByRole('link', { name: 'Write another title' }).click();
	const box = mine.getByRole('textbox');
	await expect(box).toBeFocused();
	await mine.getByRole('button', { name: 'Save' }).click();
	await expect(mine.getByRole('alert')).toHaveText('Write a title first.');
	await box.fill(title);
	await mine.getByRole('button', { name: 'Save' }).click();
	await said(page, 'The title is saved.');
	await expect(mine.getByRole('button', { name: 'Undo' })).toBeFocused();
	await expect(mine.getByRole('heading', { level: 3 })).toHaveText(title);

	await mine.getByRole('link', { name: 'Link to a problem' }).click();
	await isReadable(page, 'a crash and its box');
	await box.fill('999999');
	await mine.getByRole('button', { name: 'Link', exact: true }).click();
	await expect(mine.getByRole('alert')).toContainText('No problem has this number');
	await expect(box).toHaveValue('999999');
	const other = await another(browser, page, 'resident.crash');
	await open(other, '/problems?q=Objects%20I%20just%20built');
	const about = await main(other)
		.getByRole('article')
		.getByRole('link')
		.first()
		.getAttribute('href');
	await box.fill(new URL(about ?? '', page.url()).href);
	await mine.getByRole('button', { name: 'Link', exact: true }).click();
	await said(page, 'The problem is saved.');
	await expect(mine).toContainText('Objects I just built are hard to select');

	// The team finds it on the page of the problem. Nobody else does.
	await open(page, about ?? '');
	const lead = main(page).locator(`a[href*="/crashes?group=${id}#"]`);
	await expect(lead).toContainText('1 report');
	await isReadable(page, 'a problem with crashes');
	await open(other, about ?? '');
	await expect(main(other).locator('a[href*="/crashes"]')).toHaveCount(0);
	expect(await (await other.request.get(`${about ?? ''}/__data.json`)).text()).not.toContain(title);
	await lead.click();
	await expect(mine).toContainText(title);
	await expect(mine.getByRole('heading', { level: 3 })).toBeInViewport();

	// Fixed, taken back, then fixed again: an older version changes nothing, the fixed one does.
	const fix = async () => {
		await mine.getByRole('link', { name: 'Fixed in a version' }).click();
		await box.fill('0.9.18');
		await mine.getByRole('button', { name: 'Save' }).click();
		await said(page, 'Marked as fixed.');
		await expect(mine).toContainText('Fixed in 0.9.18');
	};
	await fix();
	await mine.getByRole('button', { name: 'Undo' }).click();
	await said(page, 'Undone.');
	await expect(mine).not.toContainText('Fixed in 0.9.18');
	await fix();
	await send(request, crashAt(place, '0.9.17', 300));
	await page.reload();
	await expect(mine).toContainText('Fixed in 0.9.18');
	await send(request, crashAt(place, '0.9.18', 400));
	await page.reload();
	await expect(mine).toContainText('Back in 0.9.18');
	await expect(mine).toContainText('It was fixed, then a report came from this version.');
	await page.waitForLoadState('networkidle');
	await isReadable(page, 'a crash that is back');

	await mine.getByRole('button', { name: 'It’s a driver bug' }).click();
	await said(page, 'Marked as a driver bug.');
	await mine.getByRole('button', { name: 'Open again' }).click();
	await said(page, 'It is open again.');
	await mine.getByRole('button', { name: 'Not about this problem' }).click();
	await said(page, 'It is linked to no problem.');

	const founder = await another(browser, page, 'founder');
	await open(founder, '/settings/activity');
	const log = main(founder).getByRole('listitem').filter({ hasText: developer });
	await expect(log.filter({ hasText: 'Marked a crash as fixed in 0.9.18' })).toHaveCount(2);
	await expect(log.filter({ hasText: `Called a crash “${title}”` })).toHaveCount(1);
	await expect(log.filter({ hasText: 'Unlinked a crash' })).toContainText(title);
	await isReadable(founder, 'the crashes in the activity log');
});

test('nobody else sees the crashes', async ({ page, browser, request }) => {
	const place = placeFor(page, '3c');
	await send(request, crashAt(place));
	await page.goto('/crashes');
	await expect(page).toHaveURL('/sign-in?to=%2Fcrashes');
	for (const name of ['resident', 'tester', 'moderator', 'qa']) {
		const someone = await another(browser, page, name);
		expect((await someone.goto('/crashes'))?.status(), name).toBe(403);
		const data = await someone.request.get(`/crashes/__data.json?q=${place}`);
		expect(await data.text()).not.toContain('aurora_viewer');
		const headers = { origin: new URL(someone.url()).origin };
		for (const action of ['name', 'link', 'unlink', 'fix', 'driver', 'open', 'undo']) {
			const form = { id: '1', made: '1', text: '0.9.17' };
			const sent = await someone.request.post(`/crashes?/${action}`, { headers, multipart: form });
			expect(sent.status(), `${name} may not ${action}`).toBe(403);
		}
		await open(someone, '/problems');
		await expect(someone.getByRole('link', { name: 'Crashes' })).toHaveCount(0);
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('the crashes still work', async ({ page, request }) => {
		const place = placeFor(page, '4d');
		await send(request, crashAt(place));
		await page.goto('/sign-in?to=/crashes');
		await askCode(page, nameFor(page, 'developer.paper'));
		await page.getByLabel('Your 6-digit code').fill(CODE);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expect(page).toHaveURL('/crashes');
		await main(page).getByRole('searchbox').fill(place);
		await page.keyboard.press('Enter');
		await line(page, place).getByRole('link').first().click();
		const mine = main(page)
			.getByRole('listitem')
			.filter({ has: page.locator('.decisions') });
		await mine.getByRole('link', { name: 'Fixed in a version' }).click();
		await mine.getByRole('textbox').fill('soon');
		await mine.getByRole('button', { name: 'Save' }).click();
		// It comes back open, with what was typed.
		await expect(mine.getByRole('alert')).toContainText('Write its number');
		await expect(mine.getByRole('textbox')).toHaveValue('soon');
		await mine.getByRole('textbox').fill('0.9.18');
		await mine.getByRole('button', { name: 'Save' }).click();
		await said(page, 'Marked as fixed.');
		await mine.getByRole('button', { name: 'Undo' }).click();
		await expect(mine.getByRole('link', { name: 'Link to a problem' })).toBeVisible();
	});
});
