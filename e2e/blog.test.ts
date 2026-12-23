import { expect, test, type Page } from '@playwright/test';
import {
	another,
	isDrawn,
	isPhone,
	isReadable,
	nameFor,
	open,
	picture,
	ready,
	signIn,
	write
} from './open.ts';

// The blog and the news of Aurora's site. Each test writes its own posts, and finds them by their title.

interface OnSite {
	version: number;
	posts: {
		slug: string;
		author: string;
		tags: string[];
		freeToShare: boolean;
		cover: { url: string; description: string } | null;
		languages: Record<string, { title: string; summary: string; html: string } | undefined>;
	}[];
}

const main = (page: Page) => page.getByRole('main');
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
const title = (page: Page, name = 'Title') =>
	main(page).getByRole('textbox', { name, exact: true });
const text = (page: Page, name = 'Text') => main(page).getByRole('textbox', { name, exact: true });
const line = (page: Page, name: string) =>
	main(page).getByRole('listitem').filter({ hasText: name });
const step = (page: Page, name: string) =>
	main(page).getByRole('navigation', { name: 'Steps' }).getByRole('link', { name });
const saved = (page: Page) =>
	expect(
		main(page)
			.getByRole('status')
			.filter({ hasText: /^Saved$/ })
	).toHaveCount(1);

/** Starts a post. Gives its address. */
async function start(page: Page, words: string, body: string) {
	await open(page, '/blog');
	await button(page, 'New post').click();
	await page.waitForURL(/\/blog\/\d+$/);
	await page.waitForLoadState('networkidle');
	await title(page).fill(words);
	await write(text(page), body);
	await saved(page);
	return new URL(page.url()).pathname;
}

async function toPublish(page: Page) {
	await step(page, 'Publish').click();
	await page.waitForURL(/step=publish/);
	await page.waitForLoadState('networkidle');
}

/** What the site reads, without an account. */
async function onSite(page: Page, words: string) {
	const answer = await page.context().browser()?.newContext();
	if (!answer) throw new Error('No browser');
	const came = await answer.request.get(new URL('/blog/posts.json', page.url()).href);
	expect(came.status()).toBe(200);
	const all = (await came.json()) as OnSite;
	expect(all.version).toBe(1);
	const sees = async (address: string) => (await answer.request.get(address)).status();
	return { post: all.posts.find(({ languages }) => languages.en?.title === words), sees };
}

test('the community manager writes a post and publishes it', async ({ page }) => {
	// Many steps, and GitHub's machines are slower than a PC.
	test.slow();
	const words = isPhone(page) ? 'Rain on the paper roof' : 'Snow on the glass bridge';
	await signIn(page, nameFor(page, 'community.writes'));
	if (isPhone(page)) await page.getByRole('button', { name: /^Menu/ }).click();
	else await page.getByRole('button', { name: /^Team/ }).hover();
	await page.getByRole('banner').getByRole('link', { name: 'Blog & News' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blog & News');
	await isReadable(page, 'the posts of the blog');
	await button(page, 'New post').click();
	await page.waitForURL(/\/blog\/\d+$/);
	const address = new URL(page.url()).pathname;

	await expect(title(page)).toBeFocused();
	await ready(text(page));
	await page.keyboard.type(words);
	await page.keyboard.press('Enter');
	await expect(text(page)).toBeFocused();
	await page.keyboard.type('It is **here**.');
	await page.keyboard.press('Enter');
	await main(page).getByRole('button', { name: 'Heading', exact: true }).click();
	await page.keyboard.type('What is new');
	await page.keyboard.press('Enter');
	await main(page)
		.locator('input[type=file]')
		.setInputFiles(await picture(page, 'hill.png', '#a3e'));
	await isDrawn(text(page).locator('figure img'));
	await main(page)
		.getByRole('textbox', { name: /^What the picture shows/ })
		.fill('A violet hill');
	await saved(page);
	await isReadable(page, 'a post that is being written');
	await open(page, address);
	await expect(title(page)).toHaveValue(words);
	await ready(text(page));
	await expect(text(page).locator('h2')).toHaveText('What is new');
	await expect(text(page).locator('strong')).toHaveText('here');
	await expect(text(page).getByRole('textbox')).toHaveValue('A violet hill');

	await button(page, 'Add French').click();
	await page.waitForURL(/language=fr/);
	await expect(main(page)).toContainText(`In English: ${words}`);
	await title(page, 'French title').fill('Un pont');
	await write(text(page, 'French text'), 'Il est là.');
	await saved(page);
	await button(page, 'Remove the French version').click();
	await expect(main(page)).toContainText('The French version is removed.');
	await button(page, 'Undo').click();
	await expect(title(page, 'French title')).toHaveValue('Un pont');

	await toPublish(page);
	const cover = await picture(page, 'cover.png', '#3ae');
	await main(page).locator('input[type=file]').setInputFiles(cover);
	await main(page).getByRole('textbox', { name: 'What the cover shows' }).fill('A blue sky');
	await main(page).getByRole('textbox', { name: 'Summary in English' }).fill('All of it at once.');
	await main(page).getByText('News', { exact: true }).click();
	await main(page).getByRole('textbox', { name: 'Tags' }).fill('sky, weather,');
	await expect(button(page, 'Remove “weather”')).toBeVisible();
	await expect(main(page).getByRole('checkbox', { name: 'Free to share' })).toBeChecked();
	await saved(page);
	await isReadable(page, 'the last step of a post');
	expect((await onSite(page, words)).post).toBeUndefined();

	await link(page, 'Show the preview').click();
	const preview = main(page).getByRole('region', { name: 'Preview' });
	await expect(preview.getByRole('heading', { name: 'What is new' })).toBeVisible();
	await expect(preview).toContainText('Free to share: you may copy');
	await preview.getByRole('link', { name: 'French' }).click();
	await expect(preview).toContainText('Il est là.');

	await button(page, 'Publish').click();
	await button(page, 'Yes, publish').click();
	await expect(main(page)).toContainText('On the site since');
	const { post, sees } = await onSite(page, words);
	expect(post).toMatchObject({
		author: nameFor(page, 'community.writes'),
		tags: ['sky', 'weather'],
		freeToShare: true,
		cover: { description: 'A blue sky' },
		languages: { en: { summary: 'All of it at once.' }, fr: { html: '<p>Il est là.</p>' } }
	});
	expect(post?.slug).toMatch(/^\d{4}-\d\d-\d\d-(rain|snow)-on-the-/);
	const inside =
		/src="([^"]+)" alt="A violet hill"/.exec(post?.languages.en?.html ?? '')?.[1] ?? '';
	expect(new URL(inside).origin).toBe(new URL(page.url()).origin);
	const pictures = [inside, post?.cover?.url ?? ''];
	for (const one of pictures) expect(await sees(one)).toBe(200);

	await step(page, 'Write').click();
	await expect(main(page)).toContainText('what you change is seen there at once');
	await title(page).fill('');
	await expect(main(page).getByRole('alert')).toContainText('it needs a title');
	await title(page).fill(`${words}!`);
	await saved(page);
	expect((await onSite(page, `${words}!`)).post?.slug).toBe(post?.slug);

	await toPublish(page);
	await link(page, 'Take it off the site').click();
	await button(page, 'Take it off').click();
	await expect(button(page, 'Publish')).toBeVisible();
	expect((await onSite(page, `${words}!`)).post).toBeUndefined();
	for (const one of pictures) expect(await sees(one)).toBe(404);
	await expect(main(page)).toContainText(post?.slug ?? '?');

	await link(page, 'Delete the draft').click();
	await button(page, 'Delete').click();
	await expect(main(page).getByRole('status')).toContainText(`“${words}!” is deleted.`);
	await button(page, 'Undo').click();
	await expect(title(page)).toHaveValue(`${words}!`);
});

test('a post waits for its day, and can be cancelled', async ({ page }) => {
	const thing = isPhone(page) ? 'lamp' : 'boat';
	const words = `Seven ${thing}s in the fog`;
	await signIn(page, nameFor(page, 'manager.plans'));
	await start(page, words, 'It comes later.');
	await toPublish(page);
	await main(page).getByText('Later', { exact: true }).click();
	await main(page).getByLabel('Day').fill('2020-01-01');
	await button(page, 'Schedule').click();
	await expect(main(page).getByRole('alert')).toContainText('This moment is already past.');
	const day = `${String(new Date().getFullYear() + 1)}-03-04`;
	await main(page).getByLabel('Day').fill(day);
	await main(page).getByLabel('Time in Paris').fill('09:30');
	await expect(main(page)).toContainText('March 4 at 09:30, Paris time.');
	// The hub takes its time, and one goes on writing meanwhile.
	await page.route(/\/blog\/\d+/, async (route) => {
		await new Promise((done) => setTimeout(done, 600));
		await route.continue();
	});
	const summary = main(page).getByRole('textbox', { name: 'Summary' });
	await summary.fill('Soon');
	await button(page, 'Schedule').click();
	await summary.fill('Soon, in the fog.');
	await expect(main(page)).toContainText('It’s scheduled.');
	await page.unroute(/\/blog\/\d+/);
	await saved(page);
	await open(page, page.url());
	await expect(summary).toHaveValue('Soon, in the fog.');
	await expect(main(page)).toContainText(`${day}-seven-`);
	expect((await onSite(page, words)).post).toBeUndefined();

	await main(page).getByText('Change the address').click();
	const field = main(page).getByRole('textbox', { name: 'End of the address' });
	await field.fill(`My ${thing} & Me`);
	await field.blur();
	await expect(field).toHaveValue(`my-${thing}-me`);
	await saved(page);

	await open(page, `/blog?q=${encodeURIComponent(words)}`);
	await expect(line(page, words)).toContainText('Scheduled');
	await expect(line(page, words)).toContainText('09:30, Paris time');
	await link(page, words).click();
	await toPublish(page);
	await button(page, 'Cancel the schedule').click();
	await expect(main(page)).toContainText(`my-${thing}-me`);
	await expect(link(page, 'Delete the draft')).toBeVisible();
});

test('nothing one writes is lost when the network goes', async ({ page }) => {
	const words = isPhone(page) ? 'The clock of the mill' : 'The clock of the school';
	await signIn(page, nameFor(page, 'community.gone'));
	const address = await start(page, words, 'In the morning.');
	await page.route(/\/blog\/\d+/, (route) =>
		route.request().method() === 'POST' ? route.abort() : route.continue()
	);
	await write(text(page), 'At noon.');
	await expect(main(page).getByRole('alert')).toContainText('Not saved yet.');
	let asked = false;
	page.on('dialog', async (dialog) => {
		asked = true;
		await dialog.dismiss();
	});
	await link(page, 'All posts').click();
	await expect.poll(() => asked).toBe(true);
	await expect(page).toHaveURL(address);
	await page.unroute(/\/blog\/\d+/);
	await expect(main(page).getByRole('alert')).toHaveCount(0, { timeout: 15_000 });
	await saved(page);
});

test('two people write at the same time, and nothing is lost', async ({ page, browser }) => {
	const words = isPhone(page) ? 'The clock of the pond' : 'The clock of the tower';
	await signIn(page, nameFor(page, 'community.first'));
	const address = await start(page, words, 'In the morning.');
	const other = await another(browser, page, 'manager.second');
	await open(other, address);
	await ready(text(other));
	await expect(text(other)).toHaveText('In the morning.');
	await write(text(other), 'In the evening.');
	await saved(other);
	await write(text(page), 'At night.');
	await expect(main(page)).toContainText('Someone else just changed this.');
	await main(page).getByText('What they wrote').click();
	await expect(main(page)).toContainText('In the evening.');
	await isReadable(page, 'a post that someone else changed');
	await button(page, 'Keep mine').click();
	await saved(page);
	await title(other).fill(`${words}, again`);
	await expect(main(other)).toContainText('Someone else just changed this.');
	await button(other, 'Take theirs').click();
	await expect(text(other)).toHaveText('At night.');
	await expect(title(other)).toHaveValue(words);
	await saved(other);
});

test('the blog is written without JavaScript too', async ({ page, browser }) => {
	const words = isPhone(page) ? 'A plain wooden spoon' : 'A plain copper kettle';
	const plain = await another(browser, page, 'community.plain', false);
	await plain.goto('/blog');
	await button(plain, 'New post').click();
	await title(plain).fill(words);
	await text(plain).fill('## Inside\n\nTea.');
	await button(plain, 'Save').click();
	await expect(title(plain)).toHaveValue(words);
	await button(plain, 'Add Japanese').click();
	await title(plain, 'Japanese title').fill('やかん');
	await button(plain, 'Save').click();
	await step(plain, 'Publish').click();
	await main(plain).getByRole('textbox', { name: 'Tags' }).fill('tea, kitchen');
	await button(plain, 'Save').click();
	await expect(main(plain).getByRole('textbox', { name: 'Tags' })).toHaveValue('tea, kitchen');
	await button(plain, 'Publish').click();
	await expect(main(plain)).toContainText('On the site since');
	expect((await onSite(plain, words)).post).toMatchObject({
		tags: ['tea', 'kitchen'],
		languages: { en: { html: '<h2>Inside</h2><p>Tea.</p>' } }
	});
	await link(plain, 'Take it off the site').click();
	await button(plain, 'Take it off').click();
	await link(plain, 'Delete the draft').click();
	await button(plain, 'Delete').click();
	await button(plain, 'Undo').click();
	await expect(title(plain)).toHaveValue(words);
});

test('nobody else sees anything of a draft', async ({ page, browser }) => {
	// Many steps, and GitHub's machines are slower than a PC.
	test.slow();
	const words = isPhone(page) ? 'The secret of the red door' : 'The secret of the blue door';
	const writer = await another(browser, page, 'community.hides');
	const post = await start(writer, words, 'Not yet.');
	const headers = { origin: new URL(writer.url()).origin };
	const added = await writer.request.post(`${post}?/picture`, {
		multipart: { picture: await picture(writer, 'door.png', '#e33') },
		headers: { ...headers, accept: 'application/json', 'x-sveltekit-action': 'true' }
	});
	const id = /[0-9a-f]{8}-[0-9a-f-]{27}/.exec(await added.text())?.[0] ?? '';
	expect(id).not.toBe('');
	const drawing = `/pictures/${id}/large`;
	expect((await writer.request.get(drawing)).status()).toBe(200);

	expect((await page.request.get(drawing)).status()).toBe(404);
	await open(page, post);
	await expect(page).toHaveURL(`/sign-in?to=${encodeURIComponent(post)}`);
	await signIn(page, nameFor(page, 'florist.curious'));
	const people = [page];
	for (const name of ['developer.curious', 'moderator.curious', 'qa.curious'])
		people.push(await another(browser, page, name));
	for (const { request } of people) {
		for (const address of [
			'/blog',
			post,
			`${post}?step=publish&preview=en`,
			`${post}/__data.json`
		]) {
			const came = await request.get(address);
			expect(await came.text(), address).not.toContain(words);
			if (!address.endsWith('.json')) expect(came.status(), address).toBe(403);
		}
		expect((await request.get(drawing)).status()).toBe(404);
		for (const action of [
			'/blog?/add',
			'/blog?/putBack',
			...['text', 'picture', 'addText&language=fr', 'removeText&language=fr'].map(
				(one) => `${post}?/${one}`
			),
			...['settings', 'publish', 'unpublish', 'remove'].map((one) => `${post}?/${one}`)
		]) {
			const came = await request.post(action, { form: { title: 'Mine!' }, headers });
			expect(came.status(), action).toBe(403);
		}
	}
	expect((await onSite(page, words)).post).toBeUndefined();
	await open(writer, post);
	await expect(title(writer)).toHaveValue(words);
});

test('the site reads the published posts, and nothing of the others', async ({ request }) => {
	const answer = await request.get('/blog/posts.json');
	const all = await answer.text();
	// The made-up posts: one is on the site, one is to come and one is a draft.
	expect(all).toContain('Aurora 0.9.16 est sortie');
	for (const words of ['How the rain learned', 'Five small settings', 'tilda.reed'])
		expect(all).not.toContain(words);

	const { 'cache-control': kept, etag = '', 'set-cookie': cookie } = answer.headers();
	expect([kept, cookie]).toEqual(['public, max-age=60', undefined]);
	const again = await request.get('/blog/posts.json', { headers: { 'if-none-match': etag } });
	// Unless another test published something in between.
	expect(again.status() === 304 || again.headers().etag !== etag).toBe(true);
	// Nobody else ever gets a cookie that was meant for one person.
	const old = await request.get('/blog/posts.json', { headers: { cookie: 'session=over' } });
	expect(old.headers()['set-cookie']).toContain('session=');
	expect(old.headers()['cache-control']).toBe('private, no-cache');
});
