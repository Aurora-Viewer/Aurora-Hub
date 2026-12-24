import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { Brought, BroughtPost } from '../../src/lib/import.ts';
import { isReadable, open, picture, signIn } from '../open.ts';

// The import needs the maintenance, which is for the whole hub.

const main = (page: Page) => page.getByRole('main');
const card = (page: Page) => main(page).getByRole('region', { name: 'In this folder' });
const choose = (page: Page, folder: string) =>
	page.locator('input[webkitdirectory]').setInputFiles(folder);

const post = (number: number, title: string, more: Partial<BroughtPost> = {}): BroughtPost => ({
	source: 'fider',
	number,
	kind: 'idea',
	status: 'new',
	title,
	body: `${title}, please.`,
	at: '2026-10-05T12:00:00Z',
	votes: 4,
	team: false,
	pictures: [],
	comments: [],
	...more
});

const BROUGHT: Brought = {
	project: 'Aurora-Viewer/Somewhere-Else',
	posts: [
		post(90_001, 'A quokka in the corner of the map', {
			pictures: ['quokka.png', 'lost.png'],
			comments: [
				{
					number: 70_001,
					at: '2026-10-06T12:00:00Z',
					body: 'Two of them.',
					team: false,
					pictures: []
				}
			]
		}),
		post(90_002, 'A narwhal in the water', { status: 'declined' }),
		post(90_003, 'The narwhal is upside down', { source: 'github', kind: 'problem' })
	],
	articles: [
		{
			slug: '2026-10-05-the-quokka-is-coming',
			kind: 'blog',
			at: '2026-10-05T12:00:00Z',
			free: true,
			texts: [
				{ language: 'en', title: 'The quokka is coming', summary: 'It is small.', body: 'Soon.' }
			],
			pictures: []
		}
	]
};

/** What the site reads of the blog. */
const published = async (page: Page) => (await page.request.get('/blog/posts.json')).text();

/** Both screens, one after the other: only one can turn the maintenance on. */
async function isReadableEverywhere(page: Page, what: string) {
	for (const width of [390, 1440]) {
		await page.setViewportSize({ width, height: 900 });
		await isReadable(page, `${what}, ${String(width)} px`);
	}
}

test('a founder brings a folder, brings it again, and takes it back', async ({
	page,
	browser
}, info) => {
	test.setTimeout(180_000);
	const [folder, other] = [info.outputPath('folder'), info.outputPath('other')];
	await mkdir(`${folder}/pictures`, { recursive: true });
	await mkdir(other, { recursive: true });
	await writeFile(`${folder}/posts.json`, JSON.stringify(BROUGHT));
	await writeFile(`${other}/notes.txt`, 'Something else');

	await signIn(page, 'founder.import');
	const { buffer } = await picture(page, 'quokka.png', '#335577');
	await writeFile(`${folder}/pictures/quokka.png`, buffer);

	// On an open hub, it says why it cannot, and leads to the switch.
	await open(page, '/settings');
	await main(page).getByRole('link', { name: 'Import' }).click();
	await expect(main(page)).toContainText('Not while the hub is open');
	await isReadableEverywhere(page, 'the import on an open hub');
	await main(page).getByRole('link', { name: 'Go to the switch' }).click();
	const control = main(page).getByRole('switch', { name: /^Maintenance/ });
	await control.click();
	await expect(control).toHaveAttribute('aria-checked', 'true');

	// Without JavaScript, it only says that it needs it.
	const cookies = await page.context().storageState();
	const plain = await browser.newContext({ storageState: cookies, javaScriptEnabled: false });
	const without = await plain.newPage();
	await without.goto('/settings/import');
	// Playwright does not read what is in a <noscript> with the rest.
	const why = main(without).locator('noscript p');
	await expect(why).toBeVisible();
	await expect(why).toContainText('This page needs JavaScript');
	await expect(main(without).getByRole('button')).toHaveCount(0);
	await plain.close();

	await open(page, '/settings/import');
	await choose(page, other);
	await expect(main(page).getByRole('alert')).toContainText('There is no posts.json');
	await choose(page, folder);
	await expect(card(page)).toBeFocused();
	for (const [name, count] of [
		['Ideas', 1],
		['Problems', 1],
		['Comments', 1],
		['Pictures', 2],
		['Articles for the blog', 1]
	] as const) {
		await expect(card(page)).toContainText(new RegExp(`${name}\\s*${String(count)}`));
	}
	await expect(card(page)).toContainText('isn’t connected to Aurora-Viewer/Somewhere-Else');
	await expect(main(page)).toContainText('Fider #90002');
	await isReadableEverywhere(page, 'what the folder has');

	// The network goes away once: it tries again by itself.
	await page.route('**/settings/import/picture*', (route) => route.abort(), { times: 1 });
	await card(page).getByRole('button', { name: 'Import' }).click();
	await expect(card(page)).toContainText('The hub doesn’t answer. Trying again…');
	await expect(card(page)).toContainText('The import is done.');
	await expect(card(page).getByRole('listitem')).toHaveText([
		'2 posts added',
		'1 article added to the blog',
		'1 picture added'
	]);
	const failed = main(page).getByRole('region', { name: '2 things can’t come' });
	await expect(failed.getByRole('listitem')).toHaveText([
		/Fider #90002\s*not planned, but no reason is given/,
		/Fider #90001, a picture\s*its file isn’t in the folder/
	]);
	await isReadableEverywhere(page, 'a finished import');

	// The same folder again, as after a closed tab: nothing doubles.
	await open(page, '/settings/import');
	await choose(page, folder);
	await expect(card(page)).toContainText('All these posts are on the hub already.');
	await card(page).getByRole('button', { name: 'Import' }).click();
	await expect(card(page)).toContainText('The import is done.');
	await expect(card(page).getByRole('listitem')).toHaveCount(0);

	// Its old address leads to it, for a visitor too.
	const visitor = await (await browser.newContext({ locale: 'en-US' })).newPage();
	await visitor.goto('/from/fider/90001');
	await expect(visitor).toHaveURL(/\/ideas\/\d+$/);
	await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(BROUGHT.posts[0]!.title);
	await expect(main(visitor)).toContainText('Two of them.');
	await expect(main(visitor)).toContainText('From Fider');
	await visitor.goto('/from/github/90003');
	await expect(visitor).toHaveURL(/\/problems\/\d+$/);
	expect((await visitor.goto('/from/fider/90002'))?.status()).toBe(404);
	await expect(main(visitor)).toContainText('Fider #90002 isn’t on the hub.');
	await isReadable(visitor, 'an old address that leads nowhere');
	expect(await published(visitor)).toContain('The quokka is coming');

	// All of it goes, after a question. The article stays.
	await main(page).getByRole('button', { name: 'Remove what was imported' }).click();
	await expect(main(page)).toContainText('This can’t be undone.');
	await isReadableEverywhere(page, 'the question before it goes');
	await page.keyboard.press('Escape');
	const remove = main(page).getByRole('button', { name: 'Remove what was imported' });
	await expect(remove).toBeFocused();
	await remove.click();
	await main(page).getByRole('button', { name: 'Yes, remove them' }).click();
	await expect(main(page)).toContainText(/\d posts removed\./);
	await expect(card(page).getByRole('button', { name: 'Import' })).toBeVisible();
	expect((await visitor.goto('/from/fider/90001'))?.status()).toBe(404);
	expect(await published(visitor)).toContain('The quokka is coming');
	await visitor.context().close();

	// One line for each import, whatever its parts.
	await open(page, '/settings/activity');
	await expect(main(page).getByText('Imported 2 posts', { exact: true })).toHaveCount(1);
	await expect(main(page).getByText(/Removed \d+ imported posts/)).toHaveCount(1);

	await open(page, '/settings');
	await control.click();
	await expect(control).toHaveAttribute('aria-checked', 'false');
});
