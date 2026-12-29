import { readFile } from 'node:fs/promises';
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
	ready,
	signIn,
	write
} from './open.ts';

// What someone finds under their name. Each screen has its own people and posts: the two run at the
// same time on one hub.

const main = (page: Page) => page.getByRole('main');
const said = (page: Page) => main(page).getByRole('status').filter({ hasText: /./ });
const settings = (page: Page) => open(page, '/profile/settings');

/** Goes there from the menu under their name. */
async function choose(page: Page, name: 'My posts' | 'Following' | 'Settings') {
	await page.getByRole('button', { name: isPhone(page) ? 'Menu' : 'Your account' }).click();
	await page.getByRole('banner').getByRole('link', { name, exact: true }).click();
	await expect(main(page).getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
	await page.waitForLoadState('networkidle');
}

test('what someone follows is listed, and a star put out can be pressed again', async ({
	page
}) => {
	await signIn(page, nameFor(page, 'stargazer'));
	await choose(page, 'Following');
	await expect(main(page)).toContainText('You don’t follow anything yet.');

	await open(page, '/problems/14');
	const title = await page.getByRole('heading', { level: 1 }).innerText();
	await page.getByRole('button', { name: 'Follow this problem' }).click();
	await expect(page.getByText('We’ll tell you when this changes.')).toBeVisible();
	await open(page, '/ideas');
	await page
		.getByRole('button', { name: /^I want this/ })
		.first()
		.click();
	await expect(page.getByRole('button', { name: /^I want this/ }).first()).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	await choose(page, 'Following');
	const tab = main(page).getByRole('link', { name: 'Following' });
	await expect(tab).toHaveText(/2$/);
	await expect(main(page).getByRole('article')).toHaveCount(2);
	const star = main(page).getByRole('article').filter({ hasText: title }).locator('.end button');
	await star.click();
	await expect(tab).toHaveText(/1$/);
	await expect(star).toHaveAttribute('aria-pressed', 'false');
	await expect(star).toBeFocused();
	await expect(said(page)).toHaveText('We won’t tell you about it any more.');
	await expect(main(page).getByRole('article')).toHaveCount(2);
	await star.click();
	await expect(tab).toHaveText(/2$/);
	await star.click();
	await expect(tab).toHaveText(/1$/);

	// It leaves the list with the page.
	await choose(page, 'My posts');
	await expect(main(page)).toContainText('You haven’t posted yet.');
	await main(page).getByRole('link', { name: 'Following' }).click();
	await expect(main(page).getByRole('article')).toHaveCount(1);
});

test('a photo takes the place of the letter, and can be taken back', async ({ page }) => {
	await signIn(page, nameFor(page, 'poser'));
	await settings(page);
	const photo = main(page).locator('.heading img');
	const file = page.locator('input[type="file"]').first();
	await expect(photo).toHaveCount(0);

	await file.setInputFiles({
		name: 'notes.png',
		mimeType: 'image/png',
		buffer: Buffer.from('not a picture')
	});
	await expect(main(page).getByRole('alert')).toContainText('We can’t read “notes.png”');

	await file.setInputFiles(await picture(page, 'me.png', '#0e7490'));
	await expect(said(page)).toHaveText(/^Your photo is updated\./);
	await expect(main(page).getByRole('alert')).toHaveCount(0);
	await isDrawn(photo);
	const first = await photo.getAttribute('src');
	await isReadable(page, 'the settings, with a photo');

	await file.setInputFiles(await picture(page, 'me again.png', '#be185d'));
	await expect(photo).not.toHaveAttribute('src', first ?? '');
	await main(page).getByRole('button', { name: 'Undo' }).click();
	await expect(said(page)).toHaveText('Your photo is as it was.');
	await expect(photo).toHaveAttribute('src', first ?? '');

	// It is beside what they write.
	await open(page, isPhone(page) ? '/problems/11' : '/problems/12');
	const words = `Says ${nameFor(page, 'poser')}`;
	await write(page.locator('#comment'), words);
	await page.getByRole('button', { name: 'Comment', exact: true }).click();
	const mine = page.getByRole('listitem').filter({ hasText: words });
	await isDrawn(mine.locator('img').filter({ visible: true }));

	await settings(page);
	await main(page).getByRole('button', { name: 'Remove' }).click();
	await expect(said(page)).toHaveText(/^Your photo is removed\./);
	await expect(photo).toHaveCount(0);
	expect((await page.request.get(first ?? '')).status()).toBe(404);
});

test('adult pictures show at once for who asked for it', async ({ page }) => {
	await signIn(page, nameFor(page, 'grownup'));
	await open(page, isPhone(page) ? '/problems/11' : '/problems/12');
	const words = `Seen by ${nameFor(page, 'grownup')}`;
	await ready(page.locator('#comment'));
	await page
		.locator('input[type="file"]')
		.first()
		.setInputFiles(await picture(page, 'late.png', '#be123c'));
	await main(page).getByRole('checkbox', { name: 'Adult content' }).check();
	await write(page.locator('#comment'), words);
	await page.getByRole('button', { name: 'Comment', exact: true }).click();
	const mine = page.getByRole('listitem').filter({ hasText: words });
	await expect(mine.getByRole('link', { name: 'Show' })).toBeVisible();
	const post = page.url();

	await settings(page);
	const wanted = main(page).getByRole('switch', { name: 'Show adult pictures' });
	await expect(wanted).toHaveAttribute('aria-checked', 'false');
	await wanted.click();
	await expect(wanted).toHaveAttribute('aria-checked', 'true');
	await expect(wanted).toBeFocused();

	await open(page, post);
	await isDrawn(mine.getByRole('link', { name: 'Open picture 1 of 1 in full' }).locator('img'));
	await mine.getByRole('button', { name: 'Hide' }).click();
	await expect(mine.getByRole('link', { name: 'Show' })).toBeVisible();
});

test('the news in Second Life is turned off, and stays off', async ({ page }) => {
	await signIn(page, nameFor(page, 'quiet'));
	await settings(page);
	const wanted = main(page).getByRole('switch', { name: 'Messages in Second Life' });
	await expect(wanted).toHaveAttribute('aria-checked', 'true');
	await wanted.click();
	await expect(wanted).toHaveAttribute('aria-checked', 'false');
	await expect(wanted).toBeFocused();
	await page.reload();
	await expect(wanted).toHaveAttribute('aria-checked', 'false');
	await expect(main(page).getByRole('switch', { name: 'Show adult pictures' })).toHaveAttribute(
		'aria-checked',
		'false'
	);
});

test('another device is signed out from here', async ({ page, browser }) => {
	const second = await another(browser, page, 'traveller');
	const third = await another(browser, page, 'traveller');
	await signIn(page, nameFor(page, 'traveller'));
	await settings(page);
	const devices = main(page).getByRole('region', { name: 'Where you’re signed in' });
	await expect(devices.getByRole('listitem')).toHaveCount(3);
	await expect(devices.getByRole('listitem').first()).toContainText('This device');
	await expect(devices.getByRole('listitem').first()).toContainText('Active now');
	await isReadable(page, 'the settings, with three devices');

	// The last one that signed in is the first of the others.
	await devices.getByRole('button', { name: 'Sign out' }).first().click();
	await expect(devices.getByRole('status')).toHaveText(/^Signed out: .+ on .+\.$/);
	await expect(devices.getByRole('listitem')).toHaveCount(2);
	await expect(devices.getByRole('button', { name: 'Sign out' })).toBeFocused();
	await third.reload();
	await expect(third.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
	await second.reload();
	await expect(second.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);

	// The only other one has its button: there is no "everywhere else".
	await expect(devices.getByRole('link', { name: 'Sign out everywhere else' })).toHaveCount(0);
});

test('signing out everywhere else asks once', async ({ page, browser }) => {
	const others = [
		await another(browser, page, 'wanderer'),
		await another(browser, page, 'wanderer')
	];
	await signIn(page, nameFor(page, 'wanderer'));
	await settings(page);
	const devices = main(page).getByRole('region', { name: 'Where you’re signed in' });
	const everywhere = devices.getByRole('link', { name: 'Sign out everywhere else' });
	const question = devices.getByRole('group', { name: 'Sign out of 2 other devices?' });

	await everywhere.click();
	await expect(question).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(question).toHaveCount(0);
	await expect(everywhere).toBeFocused();

	await everywhere.click();
	await question.getByRole('button', { name: 'Sign out' }).click();
	await expect(devices.getByRole('status')).toHaveText('Signed out everywhere else.');
	await expect(devices.getByRole('listitem')).toHaveCount(1);
	for (const other of others) {
		await other.reload();
		await expect(other.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
	}
});

test('their data comes in one file', async ({ page }) => {
	const name = nameFor(page, 'archivist');
	await signIn(page, name);
	await open(page, '/problems');
	await page
		.getByRole('button', { name: /^Me too/ })
		.nth(3)
		.click();
	await settings(page);
	const coming = page.waitForEvent('download');
	await main(page).getByRole('link', { name: 'Download' }).click();
	const file = await coming;
	expect(file.suggestedFilename()).toBe('aurora-hub.json');
	const data: unknown = JSON.parse(await readFile(await file.path(), 'utf8'));
	expect(data).toMatchObject({ account: { username: name }, votes: [{}], posts: [] });
});

test('a deleted account leaves its posts, without a name', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Lanterns float sideways at dusk' : 'Marble floors squeak in fog';
	await signIn(page, nameFor(page, 'leaver'));
	await open(page, `/post?step=2&title=${encodeURIComponent(title)}`);
	await write(page.getByRole('textbox', { name: 'What happened?' }), 'It happens every day.');
	await page.getByRole('button', { name: 'Post my problem' }).click();
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
	const address = page.url();
	await expect(main(page)).toContainText(`Reported by ${nameFor(page, 'leaver')}`);

	await choose(page, 'My posts');
	await expect(main(page).getByRole('article')).toHaveCount(1);
	await expect(main(page).getByRole('article')).toContainText(title);

	await choose(page, 'Settings');
	const start = main(page).getByRole('link', { name: 'Delete…' });
	await start.click();
	const question = main(page).getByRole('group', { name: 'Delete your hub account?' });
	await expect(question).toBeFocused();
	await question.getByRole('link', { name: 'Cancel' }).click();
	await expect(start).toBeFocused();
	await start.click();
	await question.getByRole('button', { name: 'Yes, delete it' }).click();
	await expect(page).toHaveURL('/goodbye');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your hub account is deleted.');
	await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
	await isReadable(page, 'after an account is deleted');

	const visitor = await (await browser.newContext()).newPage();
	await visitor.goto(address);
	await expect(visitor.getByRole('main')).toContainText('Reported from a deleted account');
	// The page is for who has just left.
	await visitor.goto('/goodbye');
	await expect(visitor).toHaveURL('/problems');
});

test('a visitor signs in first, then finds their settings', async ({ page }) => {
	await open(page, '/profile/settings');
	await expect(page).toHaveURL('/sign-in?to=%2Fprofile%2Fsettings');
	expect((await page.request.get('/profile/my-data')).url()).toContain('/sign-in');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('the settings still work', async ({ page }) => {
		await page.goto('/sign-in?to=/profile/settings');
		await askCode(page, nameFor(page, 'simple'));
		await page.getByLabel('Your 6-digit code').fill(CODE);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expect(page).toHaveURL('/profile/settings');
		const adult = main(page).getByRole('switch', { name: 'Show adult pictures' });
		await adult.click();
		await expect(adult).toHaveAttribute('aria-checked', 'true');
		await main(page).getByRole('link', { name: 'Delete…' }).click();
		await main(page).getByRole('button', { name: 'Yes, delete it' }).click();
		await expect(page).toHaveURL('/goodbye');
	});
});
