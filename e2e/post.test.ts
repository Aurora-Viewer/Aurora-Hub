import { expect, test, type Page } from '@playwright/test';
import { askCode, CODE, isPhone, nameFor, open, ready, signIn, typeCode, write } from './open.ts';

/** Opens a post by the words of its title. */
async function openPost(page: Page, words: string) {
	await open(page, `/problems?q=${encodeURIComponent(words)}`);
	await page.getByRole('article').getByRole('link', { name: words }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText(words);
}

const comments = (page: Page) =>
	page.getByRole('region', { name: 'Comments' }).getByRole('listitem');
const field = (page: Page) => page.getByRole('textbox', { name: 'Add a comment' });
const send = (page: Page) => page.getByRole('button', { name: 'Comment', exact: true });

test('the star asks a visitor to sign in, then shines', async ({ page }) => {
	await openPost(page, isPhone(page) ? 'Friends list shows' : 'Name tags overlap');
	await page.getByRole('link', { name: 'Follow this problem: sign in first' }).click();
	await expect(page.getByText('Sign in to follow this problem.')).toBeVisible();
	await askCode(page, nameFor(page, 'follower'));
	await typeCode(page, CODE);

	const star = page.getByRole('button', { name: 'Following this problem' });
	await expect(star).toHaveAttribute('aria-pressed', 'true');
	await star.click();
	await expect(page.getByText('We won’t tell you about it any more.')).toBeVisible();
	const out = page.getByRole('button', { name: 'Follow this problem' });
	await expect(out).toHaveAttribute('aria-pressed', 'false');
	await expect(out).toBeFocused();

	// A vote asks to be told.
	await page.getByRole('button', { name: 'Me too' }).click();
	await expect(page.getByText('Thanks! Your vote is counted.')).toBeVisible();
	await expect(star).toHaveAttribute('aria-pressed', 'true');
	await page.reload();
	await expect(star).toHaveAttribute('aria-pressed', 'true');
});

test('what was wrong is still said once the editor is there', async ({ page }) => {
	await signIn(page, nameFor(page, 'early'));
	let come = () => {};
	const late = new Promise<void>((resolve) => (come = resolve));
	await page.route(/writing\/edit\.ts/, async (route) => {
		await late;
		await route.continue();
	});
	await openPost(page, isPhone(page) ? 'Fans spin up' : 'Snapshot window forgets');
	await field(page).click();
	await send(page).click();
	const wrong = page.getByRole('alert');
	await expect(wrong).toHaveText('Write something first.');
	come();
	await ready(field(page));
	await expect(field(page)).toBeFocused();
	await expect(wrong).toHaveText('Write something first.');
	await field(page).pressSequentially('S');
	await expect(wrong).toHaveCount(0);
});

test('someone comments, changes it, removes it and puts it back', async ({ page, browser }) => {
	await openPost(page, isPhone(page) ? 'Fans spin up' : 'Snapshot window forgets');
	const before = await comments(page).count();
	await page.getByRole('link', { name: 'Sign in to comment' }).click();
	await expect(page.getByText('Sign in to comment on this problem.')).toBeVisible();
	await askCode(page, nameFor(page, 'writer'));
	await typeCode(page, CODE);
	await expect(field(page)).toBeFocused();

	await send(page).click();
	await expect(page.getByRole('alert')).toHaveText('Write something first.');
	await expect(field(page)).toBeFocused();
	// What people write is text, never a part of the page.
	await field(page).pressSequentially('Same <img src="x" onerror="document.title = 1"> here.');
	await field(page).press('Enter');
	await field(page).pressSequentially('Only at **night**.');
	await send(page).click();
	await expect(page.getByText('Thanks! Your comment is posted.')).toBeVisible();
	await expect(field(page)).toHaveText('');
	await expect(page.getByRole('alert')).toHaveCount(0);
	const mine = comments(page).last();
	await expect(mine).toContainText('<img src="x" onerror="document.title = 1">');
	await expect(mine).toContainText('just now');
	await expect(mine.getByRole('paragraph').filter({ hasText: /^Only at night\.$/ })).toBeVisible();
	await expect(mine.getByRole('strong').filter({ hasText: /^night$/ })).toBeVisible();

	await mine.getByRole('button', { name: 'Edit your comment' }).click();
	const again = mine.getByRole('textbox', { name: 'Edit your comment' });
	await expect(again).toBeFocused();
	await expect(again.getByRole('strong')).toHaveText('night');
	await expect(again.getByRole('img')).toHaveCount(0);
	await write(again, 'Nothing to keep');
	await mine.getByRole('button', { name: 'Cancel' }).click();
	await expect(mine).toContainText('Only at night.');
	await mine.getByRole('button', { name: 'Edit your comment' }).click();
	await write(again, 'Same here.');
	await mine.getByRole('button', { name: 'Save' }).click();
	await expect(mine).toContainText('edited');
	await expect(mine).toContainText('Same here.');
	await expect(mine.getByRole('button', { name: 'Edit your comment' })).toBeFocused();

	// Someone else reads it, and cannot touch it.
	const elsewhere = await browser.newContext();
	const other = await elsewhere.newPage();
	await signIn(other, nameFor(page, 'reader'));
	await open(other, page.url());
	await expect(comments(other).last()).toContainText('Same here.');
	await expect(comments(other).getByRole('button')).toHaveCount(0);

	await mine.getByRole('button', { name: 'Remove your comment' }).click();
	await expect(mine).toContainText('You removed this comment.');
	await other.reload();
	await expect(comments(other)).toHaveCount(before);
	await elsewhere.close();
	const undo = page.getByRole('button', { name: 'Undo' });
	await expect(undo).toBeFocused();
	await undo.click();
	await expect(mine).toContainText('Same here.');
	await expect(mine.getByRole('button', { name: 'Edit your comment' })).toBeFocused();
});

test('the newest comments come first to the eye, the older ones when asked', async ({ page }) => {
	await openPost(page, 'Inventory window freezes');
	// The team's question stays on top, with its answers: it is not one of them.
	const thread = page.getByRole('region', { name: 'Comments' }).locator('> ol > li');
	await expect(thread).toHaveCount(10);
	const newest = await thread.last().innerText();
	await page.getByRole('link', { name: 'Show older comments' }).click();
	await expect(page).toHaveURL(/comments=60$/);
	await expect(thread).toHaveCount(20);
	expect(await thread.last().innerText()).toBe(newest);
	await expect(page.getByText('Question from the team')).toHaveCount(1);
	await expect(page.getByRole('link', { name: 'Show older comments' })).toHaveCount(0);
	await page.goBack();
	await expect(page).toHaveURL(/\/problems\?q=/);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('following and commenting still work', async ({ page }) => {
		await page.goto(`/sign-in?to=${isPhone(page) ? '/problems/17' : '/problems/18'}`);
		await askCode(page, nameFor(page, 'scriptless'));
		await page.getByLabel('Your 6-digit code').fill(CODE);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();

		await page.getByRole('button', { name: /^Follow this/ }).click();
		await expect(page.getByText('We’ll tell you when this changes.')).toBeVisible();
		await send(page).click();
		await expect(page.getByRole('alert')).toHaveText('Write something first.');
		await field(page).fill('Without a script.');
		await send(page).click();
		await expect(page.getByText('Thanks! Your comment is posted.')).toBeVisible();
		await expect(comments(page).last()).toContainText('Without a script.');
	});
});
