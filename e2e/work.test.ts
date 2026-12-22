import { expect, test, type Page } from '@playwright/test';
import { another, isPhone, isReadable, nameFor, open, signIn, write } from './open.ts';

// Who works on what. Each test writes the post it gives: ideas, because other tests count the
// problems.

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

const main = (page: Page) => page.getByRole('main');
const team = (page: Page) => page.getByRole('region', { name: 'For the team' });
const who = (page: Page) => team(page).getByRole('combobox', { name: 'Who works on it' });
const here = (page: Page) => page.locator('[aria-current="step"]');
const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ });
const row = (page: Page, title: string) => main(page).getByRole('article', { name: title });
const list = (page: Page, name: string) => main(page).getByRole('region', { name });
/** What a name is in the menu, whatever they hold. */
const choose = async (page: Page, menu: ReturnType<typeof who>, name: string) => {
	const choice = menu.locator('option').filter({ hasText: name });
	await menu.selectOption(await choice.getAttribute('value'));
};

/** The team says yes. */
async function plan(page: Page) {
	await team(page).getByRole('button', { name: 'Change the status' }).click();
	await team(page).getByRole('button', { name: 'Planned', exact: true }).click();
	await expect(here(page)).toContainText('Planned');
}

test('a project manager gives a post to a developer, and highlights it', async ({
	page,
	browser
}) => {
	const title = isPhone(page) ? 'Teapots whisper at midnight' : 'Umbrellas applaud the thunder';
	const name = nameFor(page, 'developer.give');
	await signIn(page, nameFor(page, 'florist'));
	const address = await postIt(page, title);
	const developer = await another(browser, page, 'developer.give');
	const manager = await another(browser, page, 'manager.give');

	await open(manager, address);
	await choose(manager, who(manager), name);
	await expect(team(manager).getByRole('status')).toHaveText(`Assigned to ${name}.`);
	await expect(here(manager)).toContainText('Looking into it');
	await expect(main(manager)).toContainText(`${name} is looking into it`);
	await isReadable(manager, 'a post that someone holds');

	await team(manager).getByRole('button', { name: 'Undo' }).click();
	await expect(here(manager)).toContainText('New');
	await expect(main(manager)).not.toContainText(`${name} is`);
	await choose(manager, who(manager), name);
	await expect(who(manager)).toHaveValue(/./);

	// Why it matters.
	await team(manager).getByRole('link', { name: 'Highlight' }).click();
	await expect(manager).toHaveURL(`${address}?highlight=yes`);
	const why = manager.getByRole('textbox', { name: 'Why does it matter? (optional)' });
	await expect(why).toBeFocused();
	await isReadable(manager, 'highlighting a post');
	await team(manager).getByRole('link', { name: 'Cancel' }).click();
	await expect(manager).toHaveURL(address);
	await expect(team(manager).getByRole('link', { name: 'Highlight' })).toBeFocused();
	await team(manager).getByRole('link', { name: 'Highlight' }).click();
	await why.fill('Everyone asks for it.');
	await team(manager).getByRole('button', { name: 'Highlight' }).click();
	await expect(manager).toHaveURL(address);
	await expect(team(manager)).toContainText('Super important Everyone asks for it.');
	await isReadable(manager, 'a highlighted post');

	// Residents read the name, and nothing else.
	await open(page, address);
	await expect(main(page)).toContainText(`${name} is looking into it`);
	const sent = await page.request.get(`${address}/__data.json`);
	expect(await sent.text()).not.toMatch(/Everyone asks for it|manager/);

	await open(developer, '/problems');
	await bell(developer).click();
	const news = developer.getByRole('link', { name: title });
	await expect(news).toContainText('Assigned to you');
	await expect(news).toContainText('Highlighted: Everyone asks for it.');
	await developer.keyboard.press('Escape');

	await open(developer, '/work');
	await expect(list(developer, 'What you work on')).toContainText('Everyone asks for it.');
	await isReadable(developer, 'my work');
	await row(developer, title).getByRole('button', { name: 'Let go' }).click();
	await expect(row(developer, title).getByRole('status')).toContainText('You let it go.');
	await expect(row(developer, title).getByRole('button', { name: 'Undo' })).toBeFocused();
	await row(developer, title).getByRole('button', { name: 'Undo' }).click();
	await expect(row(developer, title).getByRole('button', { name: 'Let go' })).toBeFocused();

	await open(developer, address);
	await team(developer).getByRole('button', { name: 'Let go' }).click();
	await expect(main(developer)).not.toContainText(`${name} is`);
	await open(manager, address);
	await expect(who(manager)).toHaveValue('');
	await team(manager).getByRole('button', { name: 'Remove the highlight' }).click();
	await expect(team(manager)).not.toContainText('Super important');
});

test('developers take work while the switch is on', async ({ page, browser }) => {
	test.skip(isPhone(page), 'there is one switch for the whole hub');
	const title = 'Carpets remember footsteps';
	await signIn(page, nameFor(page, 'manager.switch'));
	const address = await postIt(page, title);
	await plan(page);
	const developer = await another(browser, page, 'developer.switch');
	const name = nameFor(page, 'developer.switch');
	await open(developer, address);
	const take = team(developer).getByRole('button', { name: 'I’ll take it' });
	await expect(take).toHaveCount(0);
	await open(developer, '/work');
	await expect(list(developer, 'Not assigned yet')).toHaveCount(0);

	await open(page, '/work');
	const taking = main(page).getByRole('switch', { name: 'Developers can take work themselves' });
	await expect(taking).not.toBeChecked();
	await taking.click();
	await expect(taking).toBeChecked();
	await isReadable(page, 'the work of the team');

	await open(developer, address);
	await take.click();
	await expect(team(developer).getByRole('status')).toHaveText('It’s yours.');
	await expect(here(developer)).toContainText('Being built');
	await expect(main(developer)).toContainText(`${name} is working on it`);
	await team(developer).getByRole('button', { name: 'Undo' }).click();
	await expect(here(developer)).toContainText('Planned');
	await expect(take).toBeVisible();

	await open(developer, '/work');
	await row(developer, title).getByRole('button', { name: 'I’ll take it' }).click();
	await expect(row(developer, title)).toContainText('It’s yours.');
	// It stays where it is until the page is opened again.
	await expect(list(developer, 'Not assigned yet')).toContainText(title);
	await open(developer, '/work');
	await expect(list(developer, 'What you work on')).toContainText(title);

	// The manager's page was open all along.
	const nobody = row(page, title).getByRole('combobox', { name: `Who works on “${title}”` });
	await choose(page, nobody, '(you)');
	await expect(row(page, title).getByRole('alert')).toContainText(
		'Someone else just changed this.'
	);
	await expect(row(page, title).getByRole('combobox')).toHaveValue(/./);
	await expect(list(page, 'What the team works on')).toContainText(title);

	await taking.click();
	await expect(taking).not.toBeChecked();
	await open(developer, address);
	await team(developer).getByRole('button', { name: 'Let go' }).click();
	await expect(main(developer)).not.toContainText(`${name} is`);
	await expect(take).toHaveCount(0);
});

test('work is given without JavaScript too', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Mirrors wink on Tuesdays' : 'Candles argue politely';
	await signIn(page, nameFor(page, 'manager.plain'));
	const address = await postIt(page, title);
	await plan(page);
	const plain = await another(browser, page, 'manager.plain', false);
	await plain.goto('/work');
	const line = row(plain, title);
	await choose(plain, line.getByRole('combobox'), '(you)');
	await line.getByRole('button', { name: 'Save' }).click();
	await expect(row(plain, title)).toContainText('It’s yours.');
	await expect(list(plain, 'What you work on')).toContainText(title);
	await row(plain, title).getByRole('button', { name: 'Undo' }).click();
	await expect(list(plain, 'Not assigned yet')).toContainText(title);

	await plain.goto(address);
	await team(plain).getByRole('link', { name: 'Highlight' }).click();
	await team(plain).getByRole('button', { name: 'Highlight' }).click();
	await expect(team(plain)).toContainText('Super important');
	await team(plain).getByRole('button', { name: 'Undo' }).click();
	await expect(team(plain)).not.toContainText('Super important');
});

test('only who gives work can give it', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Staircases yawn at noon' : 'Fountains juggle oranges';
	await open(page, '/work');
	await expect(page).toHaveURL('/sign-in?to=%2Fwork');
	await signIn(page, nameFor(page, 'baker'));
	const address = await postIt(page, title);
	expect((await page.goto('/work'))?.status()).toBe(403);
	const developer = await another(browser, page, 'developer.rules');
	const moderator = await another(browser, page, 'moderator.rules');
	expect((await moderator.goto('/work'))?.status()).toBe(403);
	await open(moderator, address);
	await expect(who(moderator)).toHaveCount(0);

	const headers = { origin: new URL(page.url()).origin };
	const post = address.split('/').at(-1) ?? '';
	const take = { post, from: '', to: 'me' };
	for (const [one, where, form] of [
		[page, `${address}?/assign`, take],
		[page, '/work?/assign', take],
		[page, '/work?/taking', { wanted: 'yes' }],
		[moderator, '/work?/assign', take],
		[moderator, `${address}?/assign`, take],
		[developer, '/work?/taking', { wanted: 'yes' }],
		[developer, `${address}?/highlight`, { wanted: 'yes', text: 'Mine!' }]
	] as const) {
		expect((await one.request.post(where, { form, headers })).status(), where).toBe(403);
	}
});
