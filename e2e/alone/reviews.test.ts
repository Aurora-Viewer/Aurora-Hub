import { expect, test, type Browser, type Page } from '@playwright/test';
import { another, connectGitHub, isReadable, open, signIn } from '../open.ts';

// Pull requests: whoever wrote one asks for a review, and the team answers on GitHub. There is one
// connection to GitHub for the whole hub. Each account linked to the made-up one comes with three.

const main = (page: Page) => page.getByRole('main');
const tab = (page: Page) =>
	page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'GitHub' });
const wide = { width: 1440, height: 900 };
const narrow = { width: 390, height: 844 };

async function visit(browser: Browser, name: string, locale = 'en-US') {
	const context = await browser.newContext({ viewport: wide, locale });
	const page = await context.newPage();
	await signIn(page, name);
	return page;
}

async function link(page: Page) {
	await open(page, '/profile/settings');
	await main(page).getByRole('button', { name: 'Link it' }).click();
	await page.waitForURL(/github=linked/);
}

/** It can be read, on a computer and on a phone. */
async function looksGood(page: Page, what: string) {
	await isReadable(page, what);
	await page.setViewportSize(narrow);
	await isReadable(page, `${what}, on a phone`);
	await page.setViewportSize(wide);
}

/** The hub looks at GitHub a moment after something moved there. */
const becomes = (page: Page, look: () => Promise<void>) =>
	expect(async () => {
		await page.reload();
		await look();
	}).toPass({ timeout: 20_000 });

const CAMERA = 'Keep the camera where it was after a teleport';
const BUILD = 'Build the viewer on one more system';

test('a pull request is asked for a review, and approved', async ({ browser, page }) => {
	test.setTimeout(120_000);
	const founder = await visit(browser, 'founder.reviews');
	const author = await visit(browser, 'resident.pulls');
	await open(author, '/pull-requests');
	await expect(author).toHaveURL(/\/profile\/settings#github-title$/);
	await expect(tab(author)).toHaveCount(0);
	await connectGitHub(founder, true);

	await link(author);
	await expect(main(author)).toContainText('Only the team sees which account is yours.');
	await tab(author).click();
	await expect(author.getByRole('heading', { name: 'Your pull requests' })).toBeVisible();
	await expect(main(author)).toContainText('As resident-pulls on GitHub');
	const heading = (name: string) => author.getByRole('heading', { level: 2, name });
	// What they have to do something about comes first.
	await becomes(author, async () => {
		await expect(heading('Open the inventory twice as fast')).toBeVisible({ timeout: 1000 });
	});
	await expect(main(author)).toContainText('GitHub shows which one and why.');
	await author.waitForLoadState('networkidle');
	await looksGood(author, 'a pull request to repair');
	await main(author).getByRole('link', { name: CAMERA }).click();
	await expect(heading(CAMERA)).toBeVisible();
	await expect(main(author)).toContainText('Ready for a review');
	await looksGood(author, 'a pull request that is ready');
	const message = author.getByRole('textbox', { name: 'Anything they should know?' });
	await message.fill('I tried it on two regions.');
	await main(author).getByRole('button', { name: 'Ask for a review' }).click();
	await expect(main(author).getByRole('status')).toHaveText('The team knows.');
	await expect(heading(CAMERA)).toBeFocused();
	await expect(main(author)).toContainText('I tried it on two regions.');
	await looksGood(author, 'a pull request that waits');

	// It can be taken back, and asked again.
	await main(author).getByRole('button', { name: 'Take it back' }).click();
	await expect(main(author).getByRole('status')).toHaveText('Taken back.');
	await message.fill('I tried it on two regions.');
	await main(author).getByRole('button', { name: 'Ask for a review' }).click();
	await expect(main(author).getByRole('status')).toHaveText('The team knows.');

	// Whoever answers links their account first: a review is theirs.
	const manager = await visit(browser, 'manager.reviews');
	await manager.getByRole('button', { name: /^Team/ }).click();
	await manager.getByRole('link', { name: /^Pull requests/ }).click();
	await expect(manager.getByRole('heading', { level: 1, name: 'Pull requests' })).toBeVisible();
	await expect(main(manager)).toContainText('1 waits for an answer');
	await expect(main(manager)).toContainText('resident.pulls asked');
	await expect(main(manager).getByRole('button', { name: 'Approve' })).toHaveCount(0);
	await looksGood(manager, 'a review, without an account');
	await main(manager).getByRole('button', { name: 'Link my GitHub account' }).click();
	await expect(manager).toHaveURL(/\/reviews\?github=linked$/);
	await manager.waitForLoadState('networkidle');
	await looksGood(manager, 'a review to write');

	// An approval says that they read it, and changes need a word.
	await main(manager).getByRole('button', { name: 'Request changes' }).click();
	await expect(main(manager).getByRole('alert')).toHaveText('Write what you want to say first.');
	const words = manager.getByRole('textbox', { name: 'Your answer' });
	await expect(words).toBeFocused();
	await main(manager).getByRole('button', { name: 'Approve' }).click();
	await expect(main(manager).getByRole('alert')).toContainText('Tick this first');
	const tick = manager.getByRole('checkbox', { name: 'I read the changes on GitHub' });
	await expect(tick).toBeFocused();
	await looksGood(manager, 'a review without its tick');
	await words.fill('Well done, and **thank you**!');
	await tick.check();
	await main(manager).getByRole('button', { name: 'Approve' }).click();
	await expect(main(manager).getByRole('status')).toHaveText(`Approved on GitHub: “${CAMERA}”`);
	await expect(manager.getByRole('heading', { name: 'All answered' })).toBeFocused();
	await expect(main(manager).getByRole('region', { name: 'Answered lately' })).toContainText(
		CAMERA
	);
	await looksGood(manager, 'no review left');

	// Its author has the page open: it follows by itself, and they are told.
	await author.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect(main(author)).toContainText('the team merges it');
	const corner = author
		.getByRole('status')
		.filter({ has: author.getByRole('button', { name: 'Close', exact: true }) });
	await expect(corner).toContainText('manager.reviews approved it');

	// The bell keeps it.
	await open(author, '/ideas');
	await author.getByRole('button', { name: /^Notifications/ }).click();
	await author.getByRole('link', { name: 'manager.reviews approved it' }).click();
	await expect(heading(CAMERA)).toBeVisible();
	await expect(main(author)).toContainText('the team merges it');
	await expect(main(author)).toContainText('Well done, and thank you!');
	await looksGood(author, 'an approved pull request');
	await expect(author.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

	// Some files are for the founders.
	await main(author).getByRole('link', { name: BUILD }).click();
	await main(author).getByRole('button', { name: 'Ask for a review' }).click();
	await expect(main(author)).toContainText('A founder answers this one');
	await open(manager, '/reviews');
	await expect(main(manager)).toContainText('You can comment.');
	await expect(main(manager).getByRole('button', { name: 'Approve' })).toHaveCount(0);
	await looksGood(manager, 'a review for a founder');
	await open(founder, '/reviews');
	await expect(main(founder)).toContainText('Founders only');

	// Without JavaScript too.
	const plain = await another(browser, page, 'manager.plain', false);
	await plain.goto('/reviews');
	await main(plain).getByRole('button', { name: 'Link my GitHub account' }).click();
	await main(plain).getByRole('button', { name: 'Comment' }).click();
	await expect(main(plain).getByRole('alert')).toHaveText('Write what you want to say first.');
	await plain.getByRole('textbox', { name: 'Your answer' }).fill('A founder looks at it.');
	await main(plain).getByRole('button', { name: 'Comment' }).click();
	await expect(main(plain).getByRole('status')).toHaveText(`Commented on GitHub: “${BUILD}”`);

	// It is for who answers them.
	await open(author, '/reviews');
	await expect(
		author.getByRole('heading', { name: 'This page is not for your role.' })
	).toBeVisible();
	const headers = { origin: new URL(author.url()).origin };
	const form = { number: '501', what: 'approved', read: 'on' };
	expect((await author.request.post('/reviews', { headers, form })).status()).toBe(403);

	await connectGitHub(founder, false);
	await open(author, '/profile/settings');
	await main(author).getByRole('button', { name: 'Unlink' }).click();
	await expect(tab(author)).toHaveCount(0);
});

for (const locale of ['fr', 'ja']) {
	test(`pull requests can be read in ${locale}`, async ({ browser }) => {
		test.setTimeout(60_000);
		const founder = await visit(browser, `founder.${locale}pulls`);
		await connectGitHub(founder, true);
		const author = await visit(browser, `resident.${locale}pulls`, locale);
		await open(author, '/profile/settings');
		await author.locator('#link-github').click();
		await author.waitForURL(/github=linked/);
		await open(author, '/pull-requests');
		const camera = main(author).getByRole('link', { name: CAMERA });
		await becomes(author, () => expect(camera).toBeVisible({ timeout: 1000 }));
		await looksGood(author, `pull requests in ${locale}`);
		await camera.click();
		await looksGood(author, `a request to write in ${locale}`);
		await main(author).locator('form button').click();
		await expect(main(author).locator('form textarea')).toHaveCount(0);
		const manager = await visit(browser, `manager.${locale}pulls`, locale);
		await open(manager, '/reviews');
		await looksGood(manager, `a review without an account in ${locale}`);
		await main(manager).locator('form button').click();
		await expect(manager).toHaveURL(/github=linked$/);
		await manager.waitForLoadState('networkidle');
		await looksGood(manager, `a review in ${locale}`);
		await connectGitHub(founder, false);
	});
}
