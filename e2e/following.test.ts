import { expect, test, type Page } from '@playwright/test';
import { another, isPhone, isReadable, nameFor, open, ready, signIn, write } from './open.ts';

// The team moves a post along, and whoever follows it hears about it. Each screen has its own
// posts: the two run at the same time on one hub.

/** Opens the post with this title, and gives its address. */
async function openPost(page: Page, title: string) {
	await open(page, `/problems?q=${encodeURIComponent(title)}`);
	await page.getByRole('article').getByRole('link', { name: title }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
	await page.waitForLoadState('networkidle');
	return page.url();
}

const team = (page: Page) => page.getByRole('region', { name: 'For the team' });
const progress = (page: Page) => page.getByRole('region', { name: 'How it’s going' });
/** The part of the way where the post is. */
const here = (page: Page) => progress(page).locator('[aria-current="step"]');
const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ });

test('a new status reaches whoever voted, and can be taken back', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Zooming in on a 100% rigged dress' : 'Uploading a picture turns';
	await signIn(page, nameFor(page, 'voter'));
	const address = await openPost(page, title);
	await page.getByRole('button', { name: 'Me too' }).click();
	await expect(page.getByText('Thanks! Your vote is counted.')).toBeVisible();
	await expect(bell(page)).toHaveAccessibleName('Notifications');
	await expect(team(page)).toHaveCount(0);

	const developer = await another(browser, page, 'developer');
	await open(developer, address);
	await team(developer).getByRole('button', { name: 'Change the status' }).click();
	await team(developer).getByRole('button', { name: 'Being fixed' }).click();
	await expect(here(developer)).toContainText('Being fixed');
	await expect(team(developer).getByRole('status')).toHaveText('The status is changed.');
	const undo = team(developer).getByRole('button', { name: 'Undo' });
	await expect(undo).toBeFocused();

	// Pointing at a link reads nothing: opening the post does.
	await open(page, '/problems');
	await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
	await bell(page).click();
	const news = page.getByRole('link', { name: title }).filter({ hasText: 'Now being fixed' });
	await news.hover();
	await isReadable(page, 'the bell, with news');
	await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
	await news.click();
	await expect(here(page)).toContainText('Being fixed');
	await expect(bell(page)).toHaveAccessibleName('Notifications');

	await undo.click();
	await expect(here(developer)).toContainText('New');
	await expect(undo).toHaveCount(0);
	await page.reload({ waitUntil: 'networkidle' });
	await expect(here(page)).toContainText('New');
	await bell(page).click();
	await expect(page.getByText('You’re up to date.')).toBeVisible();
});

test('"Not planned" needs its reason, and can be opened again', async ({ page }) => {
	await signIn(page, nameFor(page, 'manager'));
	await openPost(page, isPhone(page) ? 'Avatar stays seated' : 'Menus open on the wrong screen');
	const mine = team(page);
	const box = mine.getByRole('textbox', { name: 'Why not? Everyone reads this.' });
	const say = mine.getByRole('button', { name: 'Say not planned' });
	const refuse = mine.getByRole('button', { name: 'Not planned', exact: true });

	await refuse.click();
	await expect(box).toBeFocused();
	await mine.getByRole('button', { name: 'Cancel' }).click();
	await expect(refuse).toBeFocused();
	await refuse.click();
	await say.click();
	await expect(mine.getByRole('alert')).toBeVisible();
	await box.fill('Second Life decides this, so no viewer can change it.');
	await say.click();
	await expect(progress(page)).toContainText('Second Life decides this');
	await expect(progress(page)).toContainText('Aurora team');

	// Taken back, it can be written better.
	await mine.getByRole('button', { name: 'Undo' }).click();
	await expect(box).toHaveValue('Second Life decides this, so no viewer can change it.');
	await box.fill('The server decides this.');
	await say.click();
	await expect(progress(page)).toContainText('The server decides this.');
	await mine.getByRole('button', { name: 'Reopen' }).click();
	await expect(here(page)).toContainText('Looking into it');
});

test('an update is read by everyone, and a release has its version', async ({ page, browser }) => {
	await signIn(page, nameFor(page, 'developer'));
	const address = await openPost(
		page,
		isPhone(page) ? 'Viewer asks to be updated' : 'Clock in the top bar'
	);
	const mine = team(page);
	await mine.getByRole('button', { name: 'Post an update' }).click();
	const words = 'It works on our computers. You get it this week.';
	await mine.getByRole('textbox').fill(words);
	await mine.getByRole('button', { name: 'Post it' }).click();
	await expect(progress(page)).toContainText(words);

	await mine.getByRole('button', { name: 'Change the status' }).click();
	await mine.getByRole('button', { name: 'In an update' }).click();
	const version = mine.getByRole('textbox', { name: 'Which version of Aurora has it?' });
	await version.fill('soon');
	await mine.getByRole('button', { name: 'Save' }).click();
	await expect(mine.getByRole('alert')).toBeVisible();
	await version.fill('0.9.17');
	await mine.getByRole('button', { name: 'Save' }).click();
	await expect(here(page)).toContainText('Fixed in 0.9.17');

	const visitor = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
	await open(visitor, address);
	await expect(progress(visitor).getByRole('link', { name: 'How to update' })).toBeVisible();
	await progress(visitor).getByText('All steps').click();
	await expect(progress(visitor).getByText(words)).toBeVisible();
});

test('the team asks, someone answers, and it helps', async ({ page, browser }) => {
	await signIn(page, nameFor(page, 'answerer'));
	const address = await openPost(page, isPhone(page) ? 'Emoji show as empty' : 'Shadows disappear');
	const qa = await another(browser, page, 'qa');
	await open(qa, address);
	await team(qa).getByRole('button', { name: 'Ask a question' }).click();
	await team(qa).getByRole('textbox').fill('Which graphics card do you have?');
	await team(qa).getByRole('button', { name: 'Ask it' }).click();
	const comments = (screen: Page) => screen.getByRole('region', { name: 'Comments' });
	await expect(comments(qa).getByText('Which graphics card do you have?')).toBeVisible();

	await page.reload({ waitUntil: 'networkidle' });
	await comments(page).getByRole('button', { name: 'Answer', exact: true }).click();
	const box = comments(page).getByRole('textbox', { name: 'Your answer' });
	await ready(box);
	await expect(box).toBeFocused();
	await box.fill('An RTX 4070, with the newest driver.');
	await comments(page).getByRole('button', { name: 'Answer', exact: true }).click();
	await expect(comments(page).getByText('Thanks! Your answer is posted.')).toBeVisible();

	// The answer rings for whoever asked.
	await open(qa, '/problems');
	await expect(bell(qa)).toHaveAccessibleName('Notifications, 1 unread');
	await open(qa, address);
	await comments(qa).getByRole('button', { name: 'This helps' }).click();
	const folded = comments(qa).getByText('Question from the team · answered by');
	await expect(folded).toBeVisible();
	await expect(comments(qa).locator('summary')).toBeFocused();

	await open(page, '/problems');
	await bell(page).click();
	await expect(page.getByText('Your answer helped the team')).toBeVisible();
	await page.getByRole('button', { name: 'Mark all as read' }).click();
	await expect(bell(page)).toHaveAccessibleName('Notifications');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
});

test('what just came shows by itself, once', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Mini-map forgets its zoom' : 'Search results lose my place when';
	// It is not on its way when it is looked at.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await signIn(page, nameFor(page, 'watcher'));
	const address = await openPost(page, title);
	await page.getByRole('button', { name: 'Me too' }).click();
	await expect(page.getByText('Thanks! Your vote is counted.')).toBeVisible();
	await open(page, '/ideas');
	const close = page.getByRole('button', { name: 'Close', exact: true });
	const popup = page.getByRole('status').filter({ has: close });
	await expect(popup).toHaveCount(0);

	const developer = await another(browser, page, 'developer');
	await open(developer, address);
	const say = async (words: string) => {
		await team(developer).getByRole('button', { name: 'Post an update' }).click();
		await team(developer).getByRole('textbox').fill(words);
		await team(developer).getByRole('button', { name: 'Post it' }).click();
		await expect(progress(developer)).toContainText(words);
	};
	await say('We found it, and it was tiny.');

	// The page is open: nobody does anything, and it is there.
	const look = () =>
		page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
	await look();
	await expect(popup).toContainText('We found it, and it was tiny.');
	await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
	await isReadable(page, 'what just came');
	await close.click();
	await expect(popup).toHaveCount(0);
	await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');

	// Closed is closed, also after a reload.
	await page.reload({ waitUntil: 'networkidle' });
	await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
	await page.waitForTimeout(1500);
	await expect(popup).toHaveCount(0);

	// The bell says the same: it takes its place. A press on the news opens the post.
	await say('It will be in the next one.');
	await look();
	await expect(popup).toContainText('It will be in the next one.');
	await bell(page).click();
	await expect(popup).toHaveCount(0);
	await page.keyboard.press('Escape');
	await say('It is ready.');
	await look();
	await popup.getByRole('link', { name: title }).click();
	await expect(progress(page)).toContainText('It is ready.');
	await expect(popup).toHaveCount(0);
	await expect(bell(page)).toHaveAccessibleName('Notifications');

	// They are on the post: it follows by itself, and they are told all the same.
	await page.waitForLoadState('networkidle');
	const writing = page.getByRole('textbox', { name: 'Add a comment' });
	await write(writing, 'A comment they have not finished');
	await say('It is in the next beta.');
	await look();
	await expect(progress(page)).toContainText('It is in the next beta.');
	await expect(popup).toContainText('It is in the next beta.');
	await expect(bell(page)).toHaveAccessibleName('Notifications');
	await expect(popup).toBeVisible();
	await expect(writing).toHaveText('A comment they have not finished');
});

test('a page that is open keeps what they write while the hub restarts', async ({ page }) => {
	await signIn(page, nameFor(page, 'patient'));
	await openPost(
		page,
		isPhone(page) ? 'Mini-map forgets its zoom' : 'Search results lose my place when'
	);
	const writing = page.getByRole('textbox', { name: 'Add a comment' });
	await write(writing, 'A comment they have not finished');
	await page.route(/\/(?:health|__data\.json)/, (asked) => asked.fulfill({ status: 502 }));
	const asked = page.waitForResponse(/\/health$/);
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await asked;
	await page.waitForTimeout(500);
	await expect(writing).toHaveText('A comment they have not finished');
});
