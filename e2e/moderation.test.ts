import { expect, test, type Browser, type Page } from '@playwright/test';
import { askCode, CODE, isPhone, isReadable, nameFor, open, signIn, write } from './open.ts';

// First posts that wait, and posts merged into one. Each screen has its own posts: the two run at
// the same time on one hub, with one queue.

/** Someone else, on a screen of the same size. */
async function another(browser: Browser, page: Page, name: string, javaScriptEnabled = true) {
	const other = await (
		await browser.newContext({ viewport: page.viewportSize(), javaScriptEnabled })
	).newPage();
	if (javaScriptEnabled) await signIn(other, nameFor(page, name));
	else {
		await other.goto('/sign-in');
		await askCode(other, nameFor(page, name));
		await other.getByLabel('Your 6-digit code').fill(CODE);
		await other.getByRole('button', { name: 'Sign in', exact: true }).click();
		await other.waitForURL('/problems');
	}
	return other;
}

/** Second Life names have one dot at most. */
const secondOne = (page: Page, role: string) => `${role}.two${isPhone(page) ? 'phone' : 'desktop'}`;

/** Posts a problem, and gives its address. */
async function postIt(page: Page, title: string) {
	await open(page, `/post?step=2&title=${encodeURIComponent(title)}`);
	await write(page.getByRole('textbox', { name: 'What happened?' }), 'It happens every day.');
	await page.getByRole('button', { name: 'Post my problem' }).click();
	// It may look like another one, and is not.
	const different = page.getByRole('button', { name: 'No, mine is different' });
	const posted = page.getByRole('heading', { level: 1, name: title });
	await expect(different.or(posted)).toBeVisible();
	if (await different.isVisible()) await different.click();
	await expect(posted).toBeVisible();
	await page.waitForLoadState('networkidle');
	return page.url();
}

const main = (page: Page) => page.getByRole('main');
const said = (page: Page) => main(page).getByRole('status');
const press = (page: Page, name: string) =>
	main(page).getByRole('button', { name, exact: true }).click();

/** Passes what the other tests left in the queue, up to this post. */
async function bring(page: Page, title: string) {
	const mine = main(page).locator('section').getByRole('link', { name: title, exact: true });
	for (let turn = 0; turn < 20 && !(await mine.isVisible()); turn += 1) {
		const before = page.url();
		await main(page).getByRole('link', { name: 'Skip', exact: true }).click();
		await expect(page).not.toHaveURL(before);
	}
	await expect(mine).toBeVisible();
}

test('the first post of a new account waits for a moderator', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Paper boats sink at noon' : 'Glass bridges hum at dawn';
	await signIn(page, nameFor(page, 'newcomer'));
	await open(page, `/post?step=2&title=${encodeURIComponent(title)}`);
	await expect(
		page.getByText('The team reads it first, because your account is new.')
	).toBeVisible();
	const address = await postIt(page, title);
	await expect(page.getByRole('heading', { name: 'The team reads it first' })).toBeVisible();
	await expect(page.getByRole('button', { name: /Me too|Follow/ })).toHaveCount(0);
	await isReadable(page, 'a post that waits');
	await open(page, `/problems?q=${encodeURIComponent(title)}`);
	await expect(page.getByRole('article')).toHaveCount(0);

	const moderator = await another(browser, page, 'moderator');
	if (isPhone(page)) {
		await moderator.getByRole('button', { name: 'Menu, work is waiting' }).click();
	} else {
		await moderator.getByRole('button', { name: /^Team/ }).hover();
	}
	const inMenu = moderator.getByRole('banner').getByRole('link', { name: /^Moderation queue/ });
	await expect(inMenu).toContainText('to check');
	await isReadable(moderator, 'the team’s menu');
	await inMenu.click();
	await expect(moderator.getByRole('heading', { level: 1 })).toHaveText('Moderation queue');
	await expect(inMenu).toBeHidden();
	await bring(moderator, title);
	await expect(main(moderator)).toContainText('It happens every day.');
	await expect(main(moderator)).toContainText('the account is 3 days old, with no payment info.');
	await isReadable(moderator, 'a post to check');

	await press(moderator, 'Reject');
	await expect(said(moderator)).toHaveText(`“${title}” is rejected. Nobody else will see it.`);
	await expect(main(moderator).locator('h2:focus')).toBeVisible();
	await page.goto(address, { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'Not published' })).toBeVisible();

	await press(moderator, 'Undo');
	await expect(said(moderator)).toHaveText('Undone.');
	await bring(moderator, title);
	await press(moderator, 'Publish');
	await expect(said(moderator)).toHaveText(`“${title}” is published.`);

	await open(page, '/problems');
	await page.getByRole('button', { name: /^Notifications/ }).click();
	const news = page.getByRole('link', { name: title });
	await expect(news).toContainText('Everyone can see it now');
	await news.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(page.getByRole('button', { name: 'Me too' })).toBeVisible();

	// They are known now: the next one does not wait.
	await postIt(page, `${title}, twice`);
	await expect(page.getByRole('heading', { name: 'The team reads it first' })).toHaveCount(0);
});

test('a new account has three posts waiting at most', async ({ page }) => {
	await signIn(page, secondOne(page, 'newcomer'));
	const names = isPhone(page)
		? ['Velvet drums whisper', 'Copper leaves dance', 'Marble ducks sneeze']
		: ['Silver spoons yodel', 'Amber kites grumble', 'Linen owls juggle'];
	for (const name of names) await postIt(page, name);
	await open(page, '/post');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'The team is reading your first posts'
	);
	await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0);
	await isReadable(page, 'three posts waiting');
});

test('two posts become one, and two again', async ({ page, browser }) => {
	const [goes, stays] = isPhone(page)
		? ['Teacups wander off at midnight', 'My kitchen walks away']
		: ['Umbrellas open under water', 'Rain gear acts strangely'];
	await signIn(page, nameFor(page, 'moderator'));
	const kept = await postIt(page, stays);
	const writer = await another(browser, page, 'writer');
	const old = await postIt(writer, goes);

	await page.goto(old, { waitUntil: 'networkidle' });
	const team = page.getByRole('region', { name: 'For the team' });
	await team.getByRole('button', { name: 'Merge with another post' }).click();
	const which = team.getByRole('textbox', { name: 'Which post says the same?' });
	await which.fill('999999');
	await team.getByRole('button', { name: 'Compare them' }).click();
	await expect(team.getByRole('alert')).toHaveText(
		'Write the number or the address of another post.'
	);
	await which.fill(kept);
	await team.getByRole('button', { name: 'Compare them' }).click();

	await expect(page).toHaveURL(/\/moderation\?pair=/);
	await page.waitForLoadState('networkidle');
	await expect(main(page).getByRole('article')).toContainText(['Would go', 'Would stay']);
	await expect(main(page).getByRole('article').first()).toContainText(goes);
	await isReadable(page, 'two posts side by side');
	await main(page)
		.getByRole('button', { name: /^Merge into #/ })
		.click();
	await expect(said(page)).toHaveText(`“${goes}” is now part of “${stays}”. Its author is told.`);
	await expect(page).not.toHaveURL(/pair=/);

	// Its author hears of it, and its old address leads to the one that stays.
	await writer.goto(old, { waitUntil: 'networkidle' });
	expect(writer.url()).toBe(kept);
	await expect(writer.getByRole('button', { name: 'Me too' })).toContainText('2');
	const comment = writer.getByRole('listitem').filter({ hasText: 'It happens every day.' });
	await expect(comment).toContainText(goes);
	await writer.getByRole('button', { name: /^Notifications/ }).click();
	await expect(writer.getByRole('link', { name: stays })).toContainText(
		`“${goes}” is now part of this one`
	);

	await page.goto(kept, { waitUntil: 'networkidle' });
	await page.getByText('1 similar problem was merged here').click();
	await expect(page.getByRole('listitem').filter({ hasText: goes }).first()).toBeVisible();
	await isReadable(page, 'a post with another one in it');
	await page.getByRole('button', { name: `Undo: ${goes}` }).click();
	await expect(page.getByText('1 similar problem was merged here')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'What happened' })).toBeFocused();
	await writer.goto(old, { waitUntil: 'networkidle' });
	expect(writer.url()).toBe(old);
	await expect(writer.getByRole('heading', { level: 1 })).toHaveText(goes);
});

test('look-alikes can stay two posts, even without JavaScript', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Pillows float above beds' : 'Lanterns float above harbours';
	await signIn(page, nameFor(page, 'twice'));
	await postIt(page, title);
	await postIt(page, `${title} again`);

	const moderator = await another(browser, page, 'manager', false);
	await moderator.goto('/moderation');
	await bring(moderator, `${title} again`);
	await expect(main(moderator)).toContainText('Both say');
	await press(moderator, 'Keep separate');
	const stay = `“${title} again” and “${title}” stay two posts. You won’t be asked again.`;
	await expect(said(moderator)).toHaveText(stay);
	await press(moderator, 'Undo');
	await expect(said(moderator)).toHaveText('Undone.');
	await moderator.goto('/moderation');
	await bring(moderator, `${title} again`);
	await press(moderator, 'Keep separate');
	await expect(said(moderator)).toHaveText(stay);
});

test('each role finds its own part of the queue', async ({ page, browser }) => {
	await signIn(page, nameFor(page, 'tester'));
	expect((await page.goto('/moderation'))?.status()).toBe(403);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'This page is not for your role.'
	);
	await expect(page.getByRole('button', { name: /^Team/ })).toHaveCount(0);

	// The community manager reads first posts, and does not merge.
	const community = await another(browser, page, 'community');
	expect((await community.goto('/moderation?pair=1.4'))?.status()).toBe(200);
	await expect(community.getByRole('button', { name: /^Merge into/ })).toHaveCount(0);
	await open(community, '/problems/14');
	await expect(community.getByRole('region', { name: 'For the team' })).toBeVisible();
	await expect(community.getByRole('button', { name: 'Merge with another post' })).toHaveCount(0);
});
