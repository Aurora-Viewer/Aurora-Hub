import { expect, test, type Page } from '@playwright/test';
import { askCode, CODE, holdBack, isPhone, nameFor, open, signIn, typeCode } from './open.ts';

/** The account in the header, or in the menu on a phone. */
async function openAccount(page: Page) {
	await page.getByRole('button', { name: isPhone(page) ? 'Menu' : 'Your account' }).click();
}

test('"Me too" asks a visitor to sign in, counts, and comes back to the post', async ({ page }) => {
	// A post for each screen too.
	const post = isPhone(page) ? 'Mesh hair flickers' : 'Teleport sometimes ends';
	await open(page, '/problems');
	const line = page.getByRole('article').filter({ hasText: post });
	const link = line.getByRole('link', { name: 'Sign in to say Me too' });
	const votes = Number(await link.innerText());
	await link.click();
	await expect(page.getByText('Sign in to say “Me too” on this problem.')).toBeVisible();

	await askCode(page, nameFor(page, 'voter'));
	await typeCode(page, CODE);
	await expect(page.getByRole('heading', { level: 1 })).toContainText(post);
	const box = page.getByRole('button', { name: `Me too, ${String(votes + 1)} residents` });
	await expect(box).toHaveAttribute('aria-pressed', 'true');

	await box.click();
	await expect(page.getByRole('button', { name: 'Me too' })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	await expect(
		page.getByRole('button', { name: `Me too, ${String(votes)} residents` })
	).toBeVisible();
});

test('someone votes from the list without leaving it', async ({ page }) => {
	await open(page, `/sign-in?to=${encodeURIComponent('/ideas?sort=new')}`);
	await askCode(page, nameFor(page, 'list'));
	await typeCode(page, CODE);
	await expect(page).toHaveURL('/ideas?sort=new');
	const box = page
		.getByRole('article')
		.nth(isPhone(page) ? 1 : 2)
		.getByRole('button', { name: 'I want this' });
	await box.click();
	await expect(box).toHaveAttribute('aria-pressed', 'true');
	await expect(page).toHaveURL('/ideas?sort=new');
});

test('each mistake is said in plain words, next to its field', async ({ page }) => {
	await open(page, '/sign-in');
	const name = nameFor(page, 'mistake');
	const alert = page.getByRole('alert');
	await askCode(page, '');
	await expect(alert).toHaveText('Type your Second Life username first.');
	await askCode(page, 'nova@wren');
	await expect(alert).toContainText('Use only letters and numbers');
	await askCode(page, 'nobody');
	await expect(alert).toHaveText('We can’t find “nobody” in Second Life. Check the spelling.');

	await askCode(page, name);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(alert).toHaveText('Type all 6 digits of the code.');
	for (const left of ['4 tries left.', '3 tries left.', '2 tries left.', '1 try left.']) {
		await typeCode(page, '111111');
		await expect(alert).toContainText(left);
	}
	await typeCode(page, '111111');
	await expect(alert).toContainText('Too many wrong codes.');
	await expect(page.getByRole('button', { name: /^Send a new code in \d+:\d\d$/ })).toBeDisabled();

	// Whoever typed them waits: a new code would go around it.
	await page.getByRole('button', { name: 'Change username' }).click();
	await expect(page.getByRole('textbox', { name: 'Your Second Life username' })).toBeFocused();
	await askCode(page, name);
	await expect(alert).toContainText('Try again in');
});

test('a reload stays at the code, and signing out leaves the page open', async ({ page }) => {
	await open(page, '/problems/14');
	await page.getByRole('link', { name: 'Sign in', exact: true }).click();
	await askCode(page, isPhone(page) ? 'Stay Phone' : 'Stay Desktop');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Check your local chat in Second Life'
	);
	await page.reload();
	await page.waitForLoadState('networkidle');
	await expect(page.getByText(nameFor(page, 'stay'))).toBeVisible();
	await typeCode(page, CODE);
	await expect(page).toHaveURL('/problems/14');

	// Nothing to do on "Sign in" any more.
	await page.goto('/sign-in');
	await expect(page).toHaveURL('/problems');

	await open(page, '/problems/14');
	await openAccount(page);
	await expect(
		page.getByRole('banner').getByText('Resident').filter({ visible: true })
	).toHaveCount(1);
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
	await expect(page).toHaveURL('/problems/14');
});

test('nobody uses up the codes of someone in the browser they know', async ({ browser, page }) => {
	const name = nameFor(page, 'regular');
	await signIn(page, name);
	await openAccount(page);
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();

	const stranger = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
	for (let turn = 0; turn < 3; turn++) {
		await open(stranger, '/sign-in');
		await askCode(stranger, name);
		await expect(stranger.getByLabel('Your 6-digit code')).toBeFocused();
		await stranger.context().clearCookies();
	}
	await open(stranger, '/sign-in');
	await askCode(stranger, name);
	await expect(stranger.getByRole('alert')).toContainText('That’s a lot of codes in a short time.');
	await stranger.context().close();

	await signIn(page, name);
});

test('what is typed before the page is ready stays', async ({ page }) => {
	const come = await holdBack(page);
	await page.goto('/sign-in', { waitUntil: 'commit' });
	const name = page.getByRole('textbox', { name: 'Your Second Life username' });
	await name.pressSequentially(nameFor(page, 'quick'));
	come();
	await page.waitForLoadState('networkidle');
	await expect(name).toHaveValue(nameFor(page, 'quick'));
	await page.getByRole('button', { name: 'Send me a code' }).click();
	await expect(page.getByLabel('Your 6-digit code')).toBeFocused();
});

test('the account menu closes with Escape and gives the focus back', async ({ page, viewport }) => {
	test.skip((viewport?.width ?? 0) < 1000, 'a phone has it in the menu');
	await open(page, '/sign-in');
	await askCode(page, 'menu.reader');
	await typeCode(page, CODE);
	const account = page.getByRole('button', { name: 'Your account' });
	await account.click();
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden();
	await expect(account).toBeFocused();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('signing in still works', async ({ page }) => {
		await page.goto('/sign-in?to=/ideas');
		await askCode(page, nameFor(page, 'plain'));
		await page.getByLabel('Your 6-digit code').fill(CODE);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expect(page).toHaveURL('/ideas');
		await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
	});
});
