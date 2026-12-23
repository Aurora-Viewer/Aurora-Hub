import { expect, test, type Page } from '@playwright/test';
import {
	another,
	askCode,
	CODE,
	isDrawn,
	isPhone,
	isReadable,
	nameFor,
	open,
	picture,
	signIn,
	write
} from './open.ts';

// The wall of the team. The two screens share it: each has its own people and finds its own posts by
// their words. What is pinned is the same for everyone: alone/pinned.test.ts.

const main = (page: Page) => page.getByRole('main');
const card = (page: Page, words: string) =>
	main(page).getByRole('article').filter({ hasText: words });
/** Its comments: its pictures are a list too. */
const answers = (page: Page, words: string) =>
	card(page, words)
		.getByRole('listitem')
		.filter({ has: page.locator('time') });
const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ });
const said = (page: Page, text: string) =>
	expect(main(page).getByRole('status').filter({ hasText: text })).toHaveCount(1);

/** Writes on the wall, and gives the address of the new post. */
async function post(page: Page, words: string) {
	await open(page, '/feed');
	await main(page).getByRole('link', { name: 'What are you working on?' }).click();
	await write(main(page).getByRole('textbox', { name: 'What are you working on?' }), words);
	await main(page).getByRole('button', { name: 'Post', exact: true }).click();
	const mine = card(page, words);
	await expect(mine).toBeFocused();
	const id = (await mine.getAttribute('id'))?.replace('post-', '') ?? '';
	return `/feed?post=${id}`;
}
async function comment(page: Page, on: string, words: string) {
	await card(page, on).getByRole('link', { name: 'Comment', exact: true }).click();
	await write(card(page, on).getByRole('textbox', { name: 'Comment' }), words);
	await card(page, on).getByRole('button', { name: 'Comment', exact: true }).click();
	await expect(answers(page, on).last()).toContainText(words);
}

test('someone says what they work on, and the team answers', async ({ page, browser }) => {
	const words = isPhone(page) ? 'The map opens on the wrong place' : 'The new camera window';
	const writer = nameFor(page, 'developer.wall');
	await signIn(page, writer);
	await open(page, '/feed');
	await isReadable(page, 'the wall');
	const line = main(page).getByRole('link', { name: 'What are you working on?' });
	await line.click();
	const box = main(page).getByRole('textbox', { name: 'What are you working on?' });
	await expect(box).toBeFocused();
	await page.waitForLoadState('networkidle');
	await isReadable(page, 'a post being written');

	// Nothing in it, then a number that is of nothing: what is typed stays.
	const send = main(page).getByRole('button', { name: 'Post', exact: true });
	await send.click();
	await expect(main(page).getByRole('alert')).toHaveText('Write something first.');
	await write(box, `${words}: **halfway**.`);
	await main(page)
		.locator('input[type="file"]')
		.setInputFiles(await picture(page, 'halfway.png', '#446688'));
	const about = main(page).getByRole('textbox', { name: 'Is it about a problem or an idea?' });
	await about.fill('999999');
	await send.click();
	await expect(main(page).getByRole('alert')).toContainText('No problem or idea has this number');
	await expect(about).toBeFocused();
	await expect(box).toContainText(words);
	await about.fill('#14');
	await send.click();
	const mine = card(page, words);
	await expect(mine).toBeFocused();
	await said(page, 'Your post is on the feed.');
	await expect(mine).toContainText(writer);
	await expect(mine).toContainText('Developer');
	await isDrawn(mine.locator('img').last());
	await expect(mine.locator('a[href="/problems/14"], a[href="/ideas/14"]')).toHaveCount(1);
	// The writer is not told about it, nor anyone else.
	await expect(bell(page)).toHaveAccessibleName('Notifications');

	const qa = await another(browser, page, 'qa.wall');
	await expect(bell(qa)).toHaveAccessibleName('Notifications');
	if (isPhone(page)) await qa.getByRole('button', { name: /^Menu/ }).click();
	else await qa.getByRole('button', { name: /^Team/ }).hover();
	await qa.getByRole('banner').getByRole('link', { name: 'Team feed' }).click();
	await expect(qa.getByRole('heading', { level: 1 })).toHaveText('Team feed');
	await qa.waitForLoadState('networkidle');
	const like = card(qa, words).getByRole('button', { name: 'Like' });
	await like.click();
	await expect(like).toHaveAttribute('aria-pressed', 'true');
	await expect(card(qa, words)).toContainText(nameFor(page, 'qa.wall'));
	// Someone else's: nothing to change, to pin nor to remove.
	await expect(card(qa, words).getByRole('link', { name: /^(Edit|Remove)/ })).toHaveCount(0);
	await expect(card(qa, words).getByRole('button', { name: 'Pin' })).toHaveCount(0);

	for (const each of ['One', 'Two', 'Three', 'Four']) await comment(qa, words, each);
	await comment(qa, words, `Look, @${writer}!`);
	await isReadable(qa, 'a post with its comments');

	// The bell says it once, and is quiet once the comments are read.
	await open(page, '/problems');
	await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
	await bell(page).click();
	const row = page.getByRole('link', { name: new RegExp(`${words}.*in the Team feed`) });
	await isReadable(page, 'the wall in the bell');
	await row.click();
	await expect(page).toHaveURL(/\/feed\?post=\d+$/);
	await expect(answers(page, words)).toHaveCount(5);
	await expect(card(page, words).locator('strong', { hasText: `@${writer}` })).toBeVisible();
	await expect(bell(page)).toHaveAccessibleName('Notifications');
	await main(page).getByRole('link', { name: 'Team feed' }).click();

	// On the wall, the first ones only.
	await expect(answers(page, words)).toHaveCount(3);
	await card(page, words).getByRole('link', { name: 'Show all 5 comments' }).click();
	await expect(answers(page, words)).toHaveCount(5);
	await expect(page).toHaveURL(/all=\d+/);
});

test('whoever wrote something changes it, removes it, and has an hour to undo', async ({
	page
}) => {
	const words = isPhone(page) ? 'Sorting the old doors' : 'Sorting the old windows';
	await signIn(page, nameFor(page, 'moderator.wall'));
	const address = await post(page, words);
	const mine = card(page, words);
	await mine.getByRole('link', { name: 'Edit your post' }).click();
	const box = mine.getByRole('textbox', { name: 'Edit your post' });
	await write(box, `${words}, and the new ones`);
	await mine.getByRole('button', { name: 'Save' }).click();
	await said(page, 'Your changes are saved.');
	await expect(mine).toContainText('and the new ones');
	await expect(mine).toContainText('edited');
	await expect(mine.getByRole('link', { name: 'Edit your post' })).toBeFocused();

	await comment(page, words, 'Half of them are done');
	await expect(mine.getByRole('link', { name: 'Comment', exact: true })).toBeFocused();
	const line = mine.getByRole('listitem');
	await line.getByRole('link', { name: 'Remove this comment' }).click();
	await isReadable(page, 'a comment to remove');
	await page.keyboard.press('Escape');
	await expect(line.getByRole('link', { name: 'Remove this comment' })).toBeFocused();
	await line.getByRole('link', { name: 'Remove this comment' }).click();
	await line.getByRole('button', { name: 'Remove' }).click();
	await expect(line).toHaveText(/You removed this comment\.\s*Undo/);
	await expect(line.getByRole('button', { name: 'Undo' })).toBeFocused();
	await line.getByRole('button', { name: 'Undo' }).click();
	await expect(line).toContainText('Half of them are done');

	await mine.getByRole('link', { name: 'Remove this post' }).click();
	await expect(mine).toContainText('Remove this post and its 1 comment?');
	await mine.getByRole('button', { name: 'Remove' }).click();
	await expect(mine).toHaveCount(0);
	const undo = main(page).getByRole('button', { name: 'Undo' });
	await expect(undo).toBeFocused();
	await isReadable(page, 'a post removed');
	await undo.click();
	await expect(mine).toContainText('Half of them are done');

	// Words stay while another box is open. To leave with them is asked.
	await mine.getByRole('link', { name: 'Comment', exact: true }).click();
	await write(mine.getByRole('textbox', { name: 'Comment' }), 'Not sent yet');
	await main(page).getByRole('link', { name: 'What are you working on?' }).click();
	await expect(main(page).getByRole('textbox')).toHaveCount(2);
	await mine.getByRole('link', { name: 'Comment', exact: true }).click();
	await expect(mine.getByRole('textbox', { name: 'Comment' })).toContainText('Not sent yet');
	const asked = page.waitForEvent('dialog');
	const leave = page.getByRole('banner').getByRole('link', { name: 'Aurora Hub' }).click();
	await (await asked).dismiss();
	await leave;
	await expect(page).toHaveURL(/\/feed/);
	await mine.getByRole('link', { name: 'Cancel' }).click();
	await expect(mine.getByRole('textbox')).toHaveCount(0);

	await open(page, `${address.replace(/\d+$/, '')}999999`);
	await expect(main(page)).toContainText('This post is not there any more.');
	await isReadable(page, 'a post that is gone');
});

test('who leads removes what someone else wrote, and it is in the activity log', async ({
	page,
	browser
}) => {
	const words = isPhone(page) ? 'A joke about teapots' : 'A joke about kettles';
	const writer = nameFor(page, 'community.wall');
	const community = await another(browser, page, 'community.wall');
	const address = await post(community, words);

	await signIn(page, nameFor(page, 'founder'));
	await open(page, address);
	await expect(card(page, words).getByRole('link', { name: 'Edit your post' })).toHaveCount(0);
	await card(page, words).getByRole('link', { name: 'Remove this post' }).click();
	await card(page, words).getByRole('button', { name: 'Remove' }).click();
	await expect(main(page).getByRole('button', { name: 'Undo' })).toBeFocused();
	await open(community, address);
	await expect(main(community)).toContainText('This post is not there any more.');

	await open(page, '/settings/activity');
	const log = main(page).getByRole('listitem').filter({ hasText: writer });
	await expect(log).toHaveCount(1);
	await expect(log).toContainText('Team feed');
	await expect(main(page)).not.toContainText(words);
	await isReadable(page, 'the wall in the activity log');
});

test('nobody else sees anything of the wall', async ({ page, browser }) => {
	const words = isPhone(page) ? 'Quiet orange lighthouse' : 'Quiet purple lighthouse';
	const developer = await another(browser, page, 'developer.wall');
	await open(developer, '/feed?open=new');
	await write(main(developer).getByRole('textbox').first(), words);
	await main(developer)
		.locator('input[type="file"]')
		.setInputFiles(await picture(developer, 'secret.png', '#664422'));
	await main(developer).getByRole('button', { name: 'Post', exact: true }).click();
	const drawing = card(developer, words).locator('img').last();
	await isDrawn(drawing);
	const source = await drawing.evaluate((one) => (one as HTMLImageElement).currentSrc);
	expect(source).toContain('/pictures/');
	const shown = await developer.request.get(source);
	expect(shown.status()).toBe(200);
	expect(shown.headers()['cache-control']).toBe('private, no-store');

	// A visitor signs in first. Nobody but the team gets further.
	await page.goto('/feed');
	await expect(page).toHaveURL('/sign-in?to=%2Ffeed');
	expect((await page.request.get(source)).status()).toBe(404);
	for (const name of ['resident', 'tester']) {
		const someone = await another(browser, page, name);
		expect((await someone.goto('/feed'))?.status()).toBe(403);
		expect((await someone.request.get(source)).status()).toBe(404);
		const data = await someone.request.get('/feed/__data.json');
		expect(await data.text()).not.toContain('lighthouse');
		const headers = { origin: new URL(someone.url()).origin };
		for (const action of [
			'post',
			'edit',
			'comment',
			'editComment',
			'remove',
			'undo',
			'like',
			'pin'
		]) {
			const form = { id: '1', body: 'Hello', what: 'post', wanted: 'yes' };
			const sent = await someone.request.post(`/feed?/${action}`, { headers, multipart: form });
			expect(sent.status(), `${name} may not ${action}`).toBe(403);
		}
		await open(someone, `/problems?q=${encodeURIComponent(words)}`);
		await expect(someone.getByRole('article')).toHaveCount(0);
		await expect(someone.getByRole('link', { name: 'Team feed' })).toHaveCount(0);
	}
	// Pinning is for who leads.
	const headers = { origin: new URL(developer.url()).origin };
	const form = { id: '1', wanted: 'yes' };
	const sent = await developer.request.post('/feed?/pin', { headers, multipart: form });
	expect(sent.status()).toBe(403);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('the wall still works', async ({ page }) => {
		const words = isPhone(page) ? 'Written with a feather' : 'Written with a typewriter';
		await page.goto('/sign-in?to=/feed');
		await askCode(page, nameFor(page, 'qa.paper'));
		await page.getByLabel('Your 6-digit code').fill(CODE);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expect(page).toHaveURL('/feed');
		await main(page).getByRole('link', { name: 'What are you working on?' }).click();
		await main(page).getByRole('textbox', { name: 'What are you working on?' }).fill(words);
		await main(page).getByRole('textbox', { name: 'Is it about' }).fill('nothing');
		await main(page).getByRole('button', { name: 'Post', exact: true }).click();
		// It comes back open, with what was typed.
		await expect(main(page).getByRole('alert')).toContainText('No problem or idea has this number');
		await expect(main(page).getByRole('textbox', { name: 'What are you' })).toHaveValue(words);
		await main(page).getByRole('textbox', { name: 'Is it about' }).fill('');
		await main(page).getByRole('button', { name: 'Post', exact: true }).click();
		await expect(main(page).getByRole('status').first()).toHaveText('Your post is on the feed.');
		const mine = card(page, words);
		await mine.getByRole('link', { name: 'Comment', exact: true }).click();
		await mine.getByRole('textbox', { name: 'Comment' }).fill('And it holds');
		await mine.getByRole('button', { name: 'Comment', exact: true }).click();
		await expect(mine.getByRole('listitem')).toContainText('And it holds');
		await mine.getByRole('button', { name: 'Like' }).click();
		await expect(mine.getByRole('button', { name: 'Like' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await mine.getByRole('link', { name: 'Remove this post' }).click();
		await mine.getByRole('button', { name: 'Remove' }).click();
		await expect(mine).toHaveCount(0);
		await main(page).getByRole('button', { name: 'Undo' }).click();
		await expect(mine).toContainText('And it holds');
	});
});
