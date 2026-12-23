import { expect, test, type Browser, type Page } from '@playwright/test';
import { another, connectGitHub, isReadable, open, signIn } from '../open.ts';

// Linking a GitHub account. There is one connection to GitHub for the whole hub.

const main = (page: Page) => page.getByRole('main');
const team = (page: Page) => page.getByRole('region', { name: 'For the team' });
const row = (page: Page) => main(page).getByRole('region', { name: 'GitHub' });

async function visit(browser: Browser, name: string) {
	const context = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		locale: 'en-US'
	});
	const page = await context.newPage();
	await signIn(page, name);
	return page;
}

test('someone links their GitHub account, and their issues get their name', async ({
	browser,
	page
}) => {
	test.setTimeout(60_000);
	const founder = await visit(browser, 'founder.linking');
	const developer = await visit(browser, 'developer.linking');

	// Nothing to link while the hub is not connected.
	await open(developer, '/profile/settings');
	await expect(row(developer)).toHaveCount(0);
	await connectGitHub(founder, true);

	// The team says yes, and gives it to someone GitHub does not know.
	await open(founder, `/problems?q=${encodeURIComponent('Avatar stays seated')}`);
	await main(founder).getByRole('link', { name: 'Avatar stays seated' }).first().click();
	await team(founder).getByRole('button', { name: 'Start fixing' }).click();
	await team(founder).getByRole('button', { name: 'Create issue' }).click();
	await expect(team(founder).getByRole('link', { name: 'GitHub #' })).toBeVisible();
	const post = new URL(founder.url()).pathname;
	const who = team(founder).getByRole('combobox', { name: 'Who works on it' });
	const choice = who.locator('option').filter({ hasText: 'developer.linking' });
	await who.selectOption(await choice.getAttribute('value'));
	const hint = 'developer.linking hasn’t linked a GitHub account, so nobody is assigned there.';
	await expect(team(founder)).toContainText(hint);
	await isReadable(founder, 'a post whose holder GitHub does not know');

	// Who holds it is led to the setting.
	await open(developer, post);
	await expect(team(developer)).not.toContainText('nobody is assigned');
	await team(developer)
		.getByRole('link', { name: /^Link your GitHub account/ })
		.click();
	await expect(developer).toHaveURL(/\/profile\/settings#github-title$/);
	await developer.waitForLoadState('networkidle');
	await isReadable(developer, 'an account to link');
	await row(developer).getByRole('button', { name: 'Link it' }).click();
	await developer.waitForURL(/github=linked/);
	await expect(row(developer)).toContainText('Your GitHub account is linked.');
	await expect(row(developer).getByRole('link', { name: 'developer-linking' })).toHaveAttribute(
		'href',
		'https://github.com/developer-linking'
	);
	await isReadable(developer, 'a linked account');
	await developer.setViewportSize({ width: 390, height: 844 });
	await isReadable(developer, 'a linked account on a phone');
	await developer.setViewportSize({ width: 1440, height: 900 });
	await open(founder, post);
	await expect(team(founder)).not.toContainText('hasn’t linked');

	// A word that is not theirs links nothing.
	const other = await visit(browser, 'developer.fooled');
	await open(other, '/profile/github/back?code=developer.linking&state=other');
	await expect(row(other).getByRole('alert')).toHaveText('It didn’t work. Try again in a moment.');
	await expect(row(other).getByRole('button', { name: 'Link it' })).toBeVisible();

	await open(developer, '/profile/settings');
	await row(developer).getByRole('button', { name: 'Unlink' }).click();
	await expect(row(developer)).toContainText('Your GitHub account is no longer linked.');
	await expect(row(developer).getByRole('button', { name: 'Link it' })).toBeFocused();

	// Without JavaScript too.
	const plain = await another(browser, page, 'developer.plain', false);
	await plain.goto('/profile/settings');
	await row(plain).getByRole('button', { name: 'Link it' }).click();
	await expect(row(plain)).toContainText('Your GitHub account is linked.');
	await row(plain).getByRole('button', { name: 'Unlink' }).click();
	await expect(row(plain)).toContainText('Your GitHub account is no longer linked.');

	// Whoever is signed in can, for their pull requests. A visitor cannot.
	const resident = await visit(browser, 'resident.linking');
	await open(resident, '/profile/settings');
	await expect(row(resident)).toContainText('Follow your pull requests on the hub');
	await expect(row(resident)).not.toContainText('The posts you work on');
	const visitor = await (await browser.newContext()).newPage();
	await open(visitor, '/problems');
	const headers = { origin: new URL(visitor.url()).origin };
	const sent = { headers, form: { from: 'settings' }, maxRedirects: 0 };
	expect((await visitor.request.post('/profile/github', sent)).status()).toBe(303);
	await expect(row(resident).getByRole('button', { name: 'Link it' })).toBeVisible();

	await connectGitHub(founder, false);
});
