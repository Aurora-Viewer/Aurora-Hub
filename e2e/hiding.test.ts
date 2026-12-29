import { expect, test, type Page } from '@playwright/test';
import {
	another,
	dots,
	isPhone,
	isReadable,
	more,
	nameFor,
	open,
	picture,
	signIn,
	team,
	write
} from './open.ts';

// What a moderator takes away from everyone. Each test writes the post it hides: ideas, because other
// tests count the problems.

/** Posts an idea, and gives its address. */
async function postIt(page: Page, title: string) {
	await open(page, `/post?kind=idea&step=2&title=${encodeURIComponent(title)}`);
	await write(page.getByRole('textbox', { name: 'Describe your idea' }), 'Every day, please.');
	await page.getByRole('button', { name: 'Post my idea' }).click();
	const different = page.getByRole('button', { name: 'No, mine is different' });
	const posted = page.getByRole('heading', { level: 1, name: title });
	await expect(different.or(posted)).toBeVisible();
	if (await different.isVisible()) await different.click();
	await expect(posted).toBeVisible();
	await page.waitForLoadState('networkidle');
	return new URL(page.url()).pathname;
}

async function comment(page: Page, text: string) {
	await write(page.getByRole('textbox', { name: 'Add a comment' }), text);
	await page.getByRole('button', { name: 'Comment', exact: true }).click();
	await expect(page.getByText('Your comment is posted.')).toBeVisible();
}

const main = (page: Page) => page.getByRole('main');
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
/** What gets the focus once a post is back: on a phone, the part of the team is folded again. */
const opener = (page: Page) =>
	isPhone(page) ? team(page).getByRole('button', { name: 'For the team' }) : dots(page);
const line = (page: Page, text: string) =>
	main(page).getByRole('listitem').filter({ hasText: text });

test('a moderator hides a post, and takes it back', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Turnips recite poetry' : 'Cushions tell jokes';
	await signIn(page, nameFor(page, 'gardener'));
	const address = await postIt(page, title);
	await expect(team(page)).toHaveCount(0);

	const moderator = await another(browser, page, 'moderator.post');
	await open(moderator, address);
	await more(moderator, 'Hide this post');
	const asking = moderator.getByRole('group', { name: /^Hide this post\?/ });
	await expect(asking).toBeFocused();
	await isReadable(moderator, 'hiding a post');
	await moderator.keyboard.press('Escape');
	await expect(dots(moderator)).toBeFocused();
	await expect(moderator).toHaveURL(address);

	await more(moderator, 'Hide this post');
	await button(moderator, 'Hide it').click();
	await expect(main(moderator).getByRole('heading', { name: 'Hidden by the team' })).toBeFocused();
	await expect(moderator).toHaveURL(address);
	await isReadable(moderator, 'a hidden post');

	// Its author finds it, and hears why nobody else does.
	await open(page, '/problems');
	await page.getByRole('button', { name: /^Notifications/ }).click();
	const news = page.getByRole('link', { name: title });
	await expect(news).toContainText('The team hid it');
	await news.click();
	await expect(main(page)).toContainText('Only you and the team can see this post.');
	await expect(button(page, 'Publish it')).toHaveCount(0);
	const visitor = await (await browser.newContext()).newPage();
	expect((await visitor.goto(address))?.status()).toBe(404);
	await open(visitor, `/ideas?q=${encodeURIComponent(title)}`);
	await expect(visitor.getByRole('article')).toHaveCount(0);

	await button(moderator, 'Undo').click();
	await expect(main(moderator)).toContainText('Everyone can see it now.');
	await expect(opener(moderator)).toBeFocused();
	expect((await visitor.goto(address))?.status()).toBe(200);
});

test('a moderator publishes what another one hid', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Marmalade predicts rain' : 'Doorbells hum lullabies';
	await signIn(page, nameFor(page, 'beekeeper'));
	const address = await postIt(page, title);
	const moderator = await another(browser, page, 'moderator.again');
	await open(moderator, address);
	await more(moderator, 'Hide this post');
	await button(moderator, 'Hide it').click();
	await expect(button(moderator, 'Undo')).toBeVisible();

	const colleague = await another(browser, page, 'community.again');
	await open(colleague, address);
	await expect(button(colleague, 'Undo')).toHaveCount(0);
	await button(colleague, 'Publish it').click();
	await expect(opener(colleague)).toBeFocused();
	const visitor = await (await browser.newContext()).newPage();
	expect((await visitor.goto(address))?.status()).toBe(200);
});

test('a moderator hides a comment and removes a photo', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Ladders with fewer steps' : 'Radiators collect stamps';
	const rude = 'Nobody asked you.';
	await signIn(page, nameFor(page, 'grumpy'));
	await open(page, '/profile/settings');
	const sent = await picture(page, 'me.png', '#d9a066');
	await page.locator('input[type="file"]').setInputFiles(sent);
	await expect(page.getByText('Your photo is updated.')).toBeVisible();
	const address = await postIt(page, title);
	await comment(page, rude);

	const moderator = await another(browser, page, 'moderator.comment');
	await open(moderator, address);
	const photo = line(moderator, rude).locator('img[src*="/photos/"]');
	const source = await photo.evaluate((one) => (one as HTMLImageElement).src);
	expect((await moderator.request.get(source)).status()).toBe(200);
	await link(moderator, 'Hide this comment').click();
	await expect(moderator.getByRole('group', { name: /^Hide this comment\?/ })).toBeFocused();
	await expect(main(moderator)).toContainText('You can’t undo this. They can send another one.');
	await isReadable(moderator, 'hiding a comment');

	// The photo goes, and the question stays.
	await button(moderator, 'Remove their photo').click();
	await expect(photo).toHaveCount(0);
	await expect(button(moderator, 'Remove their photo')).toHaveCount(0);
	expect((await moderator.request.get(source)).status()).toBe(404);

	await button(moderator, 'Hide it').click();
	await expect(button(moderator, 'Undo')).toBeFocused();
	await expect(moderator).toHaveURL(address);
	await expect(main(moderator).getByText(rude)).toBeHidden();
	await isReadable(moderator, 'a hidden comment');
	await moderator.getByText('Hidden by the team').click();
	await expect(main(moderator).getByText(rude)).toBeVisible();

	await open(page, address);
	await expect(line(page, rude)).toContainText('Only you and the team see this comment.');
	const visitor = await (await browser.newContext()).newPage();
	await open(visitor, address);
	await expect(visitor.getByText('No comments yet.')).toBeVisible();
	await expect(visitor.getByText('Hidden by the team')).toHaveCount(0);

	await button(moderator, 'Undo').click();
	await expect(link(moderator, 'Hide this comment')).toBeFocused();
	await open(visitor, address);
	await expect(visitor.getByText(rude)).toBeVisible();
});

test('hiding works without JavaScript', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Spoons commute by tram' : 'Curtains whistle in tune';
	await signIn(page, nameFor(page, 'plainwriter'));
	const address = await postIt(page, title);
	await comment(page, 'Go away.');

	const moderator = await another(browser, page, 'moderator.plain', false);
	await moderator.goto(address);
	await link(moderator, 'Hide this comment').click();
	await expect(main(moderator)).toContainText('Hide this comment?');
	await link(moderator, 'Cancel').click();
	await expect(moderator).toHaveURL(address);
	await link(moderator, 'Hide this comment').click();
	await button(moderator, 'Hide it').click();
	await button(moderator, 'Undo').click();
	await expect(main(moderator).getByText('Go away.')).toBeVisible();

	await more(moderator, 'Hide this post');
	await button(moderator, 'Hide it').click();
	await expect(main(moderator).getByRole('heading', { name: 'Hidden by the team' })).toBeVisible();
	await button(moderator, 'Undo').click();
	await expect(dots(moderator)).toBeVisible();
});

test('nobody hides what is not for them to decide', async ({ page, browser, baseURL }) => {
	const title = isPhone(page) ? 'Buttons elect a mayor' : 'Kettles study geology';
	await signIn(page, nameFor(page, 'developer.own'));
	const address = await postIt(page, title);
	await comment(page, 'Written by the team.');
	// Also behind the three dots.
	const hides = (who: Page) =>
		main(who).getByRole('link', { name: /^Hide this/, includeHidden: true });
	await expect(hides(page)).toHaveCount(0);

	// The page does not offer it, and the server refuses it.
	const send = (from: Page, action: string, form: Record<string, string> = {}) =>
		from.request.post(`${address}?/${action}`, { form, headers: { origin: baseURL ?? '' } });
	const id = (await main(page).locator('li[id^="comment-"]').getAttribute('id')) ?? '';
	const about = { id: id.replace('comment-', '') };
	const moderator = await another(browser, page, 'moderator.own');
	const resident = await another(browser, page, 'bystander');
	for (const other of [moderator, resident]) {
		await open(other, address);
		await expect(hides(other)).toHaveCount(0);
	}
	for (const other of [page, moderator, resident]) {
		expect((await send(other, 'hide')).status()).toBe(403);
		expect((await send(other, 'hideComment', about)).status()).toBe(403);
	}

	const manager = await another(browser, page, 'manager.own');
	await open(manager, address);
	await expect(hides(manager)).toHaveCount(2);
});
