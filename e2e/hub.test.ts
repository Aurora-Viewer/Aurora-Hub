import { expect, test, type Page } from '@playwright/test';
import { holdBack, isReadable, open, signIn, write } from './open.ts';

test('the home page opens on the problems, the most wanted first', async ({ page }) => {
	await open(page, '/');
	await expect(page).toHaveURL('/problems');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('What’s going on?');
	await expect(page.getByRole('article').first()).toContainText('Inventory window freezes');
});

test('a search follows the typing, keeps every letter and lives in the address', async ({
	page
}) => {
	await open(page, '/problems');
	const field = page.getByRole('searchbox');
	await field.pressSequentially('grey screen', { delay: 40 });
	await expect(page.getByRole('article')).toHaveCount(1);
	await expect(field).toHaveValue('grey screen');
	await expect(field).toBeFocused();
	await expect(page).toHaveURL('/problems?q=grey+screen');
	await expect(page.getByRole('status')).toHaveText('1 problem matches “grey screen”.');

	await page.getByRole('button', { name: 'Clear search' }).click();
	await expect(page).toHaveURL('/problems');
	await expect(page.getByRole('article')).toHaveCount(20);
	await expect(field).toBeFocused();
});

test('a search typed before the page is ready is searched too', async ({ page }) => {
	const come = await holdBack(page);
	await page.goto('/problems', { waitUntil: 'commit' });
	const box = page.getByRole('searchbox');
	await box.pressSequentially('grey screen');
	come();
	await expect(page).toHaveURL('/problems?q=grey+screen');
	await expect(box).toHaveValue('grey screen');
});

test('going back from a post finds the search again', async ({ page }) => {
	await open(page, '/problems?q=teleport');
	await page.getByRole('link', { name: 'Teleport sometimes ends on a grey screen' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Teleport sometimes');
	await page.goBack();
	await expect(page.getByRole('searchbox')).toHaveValue('teleport');
	await expect(page.getByRole('article')).toHaveCount(1);
});

test('nothing found shows the way to the other list', async ({ page }) => {
	await open(page, '/ideas?q=grey+screen');
	await expect(page.getByText('You may be the first to think of it.')).toBeVisible();
	await page.getByRole('link', { name: 'See 1 match in Problems' }).click();
	await expect(page).toHaveURL('/problems?q=grey+screen');
	await expect(page.getByRole('searchbox')).toHaveValue('grey screen');
	await expect(page.getByRole('article')).toHaveCount(1);
});

test('a search finds a word in another form, and a post by its number', async ({ page }) => {
	await open(page, '/problems?q=teleports');
	const first = page.getByRole('article').first();
	await expect(first).toContainText('Teleport sometimes ends on a grey screen');
	await first.getByRole('link', { name: 'Teleport sometimes ends' }).click();
	await page.waitForURL(/\/problems\/\d+$/);
	const number = new URL(page.url()).pathname.split('/').at(-1) ?? '';

	await open(page, '/ideas');
	await page.getByRole('searchbox').fill(`#${number}`);
	await expect(page.getByRole('status')).toHaveText('No idea has this number.');
	await expect(page.getByRole('link', { name: 'Sign in to post it' })).toHaveCount(0);
	await page.getByRole('link', { name: 'See 1 match in Problems' }).click();
	await expect(page.getByRole('article')).toHaveCount(1);
	await expect(page.getByRole('article')).toContainText('Teleport sometimes ends');
});

test('a search with no exact match shows the closest posts', async ({ page }) => {
	await open(page, '/problems?q=gray+screen');
	await expect(page.getByRole('status')).toHaveText('No exact match.');
	await expect(page.getByText('You may be the first')).toHaveCount(0);
	const closest = page.getByRole('region', { name: 'The closest ones' });
	await expect(closest.getByRole('article').first()).toContainText('on a grey screen');
	// The way to post comes after them.
	const toPost = page.getByRole('link', { name: 'Sign in to post it' });
	await expect(toPost).toHaveCount(1);
	await expect(closest.getByRole('link', { name: 'Sign in to post it' })).toBeVisible();
	await isReadable(page, 'the closest posts');

	await open(page, '/problems?q=zebra');
	await expect(page.getByText('You may be the first to notice it.')).toBeVisible();
	await expect(closest).toHaveCount(0);
});

test('a sign alone shows the whole list, and counts nothing', async ({ page }) => {
	await open(page, '/problems?q=%25');
	await expect(page.getByRole('article')).toHaveCount(20);
	await expect(page.getByRole('status')).toHaveText('');
});

test('the sort menu and "Show more" change the list', async ({ page }) => {
	await open(page, '/problems');
	await page.getByRole('link', { name: 'Show more' }).click();
	await expect(page.getByRole('link', { name: 'Show more' })).toHaveCount(0);
	// The other tests post some too.
	expect(await page.getByRole('article').count()).toBeGreaterThanOrEqual(25);

	await page.getByRole('search').getByRole('combobox').selectOption('fixed');
	await expect(page).toHaveURL('/problems?sort=fixed');
	await expect(page.getByRole('article')).toHaveCount(6);
});

test('the language can be changed, and stays', async ({ page, viewport }) => {
	await open(page, '/problems');
	const phone = (viewport?.width ?? 0) < 1000;
	if (phone) await page.getByRole('button', { name: 'Menu' }).click();
	await page.getByRole('banner').getByRole('combobox').selectOption('fr');
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Que se passe-t-il\u202f?');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await expect(page).toHaveTitle('Problèmes · Aurora Hub');
});

test('the phone menu closes with Escape and gives the focus back', async ({ page, viewport }) => {
	test.skip((viewport?.width ?? 0) >= 1000, 'a desktop has no such menu');
	await open(page, '/problems');
	const menu = page.getByRole('button', { name: 'Menu' });
	await menu.click();
	await expect(menu).toHaveAttribute('aria-expanded', 'true');
	await page.getByRole('banner').getByRole('link', { name: 'Ideas' }).focus();
	await page.keyboard.press('Escape');
	await expect(menu).toHaveAttribute('aria-expanded', 'false');
	await expect(menu).toBeFocused();
});

test('an address that does not exist says so in plain words', async ({ page }) => {
	const response = await page.goto('/problems/999999');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page doesn’t exist.');
});

// Every page is readable by everyone and fits the screen. In three parts, for slow machines.
for (const locale of ['en', 'fr', 'ja']) {
	test.describe(`readable by everyone (${locale})`, () => {
		test.beforeEach(async ({ context, baseURL }) => {
			await context.addCookies([{ name: 'language', value: locale, url: baseURL }]);
		});
		const isOnPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1000;
		/** The longest name there is, 63 characters, and one for each test. */
		const longName = (page: Page, part: string) =>
			`${locale}${isOnPhone(page) ? 'p' : 'd'}${part}`.padEnd(31, 'm') + '.' + 'm'.repeat(31);

		test('the pages to read', async ({ page }) => {
			for (const address of [
				'/problems',
				'/ideas',
				'/problems?q=grey',
				'/ideas?q=grey+screen',
				'/problems/14',
				'/ideas/2',
				'/sign-in',
				'/not-here'
			]) {
				await open(page, address);
				await isReadable(page, address);
			}
		});

		test('signing in, and posting', async ({ page }) => {
			await page.goto('/sign-in');
			await page.getByRole('textbox').fill('nobody');
			await page.locator('form[action^="?/send"] button').click();
			await page.getByRole('alert').waitFor();
			await isReadable(page, 'a name nobody has');

			await open(page, '/post?title=Typing+in+chat+moves+my+avatar');
			await isReadable(page, 'posting, asked to sign in');

			await signIn(page, longName(page, 'post'));
			const menu = isOnPhone(page) ? 'header-sheet' : 'account-menu';
			await page.locator(`[aria-controls="${menu}"]`).click();
			await isReadable(page, 'the problems, signed in');

			for (const address of [
				'/post',
				'/post?title=Typing+in+chat+moves+my+avatar',
				'/post?title=Typing+in+chat+moves+my+avatar&step=2',
				`/post?kind=idea&step=2&title=${'m'.repeat(120)}`,
				'/post?step=2'
			]) {
				await open(page, address);
				await isReadable(page, address);
			}
		});

		// A comment of their own, one being written again, and a field with its error.
		test('comments', async ({ page }) => {
			await signIn(page, longName(page, 'comment'));
			await open(page, '/problems/12');
			const words = `${locale}${isOnPhone(page) ? 'p' : 'd'}`.padEnd(200, 'm');
			await write(page.locator('#comment'), words);
			const send = page.locator('form[action="?/comment"] button.button');
			await send.click();
			const mine = page.locator('ol > li').filter({ hasText: words });
			await mine.waitFor();
			await isReadable(page, 'a post, commented');
			await mine.locator('button[type="button"]').first().click();
			await send.click();
			await page.getByRole('alert').waitFor();
			await isReadable(page, 'a comment being changed');
		});

		test('the team’s half, and the bell', async ({ page }) => {
			await signIn(page, `manager.${locale}${isOnPhone(page) ? 'p' : 'd'}`.padEnd(39, 'm'));
			await open(page, '/problems/14');
			await page.locator('[data-opens="status"]').click();
			await isReadable(page, 'the statuses');
			await page.locator('[data-opens="status"]').click();
			await page.locator('.team-half summary').click();
			await isReadable(page, 'what the team does less often');
			await page.locator('[data-opens="notPlanned"]').click();
			await page.locator('.team-half form button.button').click();
			await page.getByRole('alert').waitFor();
			await isReadable(page, 'a refusal without its reason');
			await page.locator('[aria-controls="bell"]').click();
			await isReadable(page, 'the bell, empty');

			await open(page, '/problems/11');
			await page.locator('.progress h2 button').click();
			await page.locator('.progress summary').click();
			await page.locator('.talk summary').click();
			await isReadable(page, 'every step, and an answered question');
		});

		test('the team’s pages', async ({ page }) => {
			await signIn(page, `manager.${locale}${isOnPhone(page) ? 'p' : 'd'}`.padEnd(39, 'n'));
			for (const address of [
				'/moderation',
				'/moderation?pair=14.11',
				'/moderation/blocked',
				'/calendar',
				'/calendar?view=list',
				'/calendar/event',
				'/calendar/event?kind=away',
				'/releases',
				'/releases?show=planned'
			]) {
				await open(page, address);
				await isReadable(page, address);
			}
		});

		test('the founders’ pages', async ({ page }) => {
			await signIn(page, `founder.${locale}${isOnPhone(page) ? 'p' : 'd'}`.padEnd(39, 'm'));
			for (const address of [
				'/members',
				'/members?q=nobody.at.all',
				'/members/roles',
				'/members/roles?role=manager',
				'/settings',
				'/settings/activity'
			]) {
				await open(page, address);
				await isReadable(page, address);
			}
		});

		test('their profile', async ({ page }) => {
			await signIn(page, longName(page, 'profile'));
			await open(page, '/profile/following');
			await isReadable(page, 'nothing followed');
			await open(page, '/problems/14');
			await page.locator('form[action$="?/follow"] button').click();
			await expect(page.locator('form[action$="?/follow"] button')).toHaveAttribute(
				'aria-pressed',
				'true'
			);
			for (const address of [
				'/profile',
				'/profile/following',
				'/profile/settings',
				'/profile/settings?ask=delete'
			]) {
				await open(page, address);
				await isReadable(page, address);
			}
		});
	});
}
