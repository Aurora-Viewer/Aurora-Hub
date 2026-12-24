import { createHmac } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import {
	another,
	bring,
	isDrawn,
	isPhone,
	isReadable,
	nameFor,
	open,
	picture,
	signIn,
	write
} from './open.ts';

// The founders' pages. The two screens share one hub and its settings: each has its own people, and
// changes its own setting and its own rights of the QA team, which no other test looks at.

const main = (page: Page) => page.getByRole('main');
const menuOf = (page: Page, name: string) =>
	main(page).getByRole('combobox', { name: `Role of ${name}`, exact: true });

/** What the made-up GitHub sends when something moves there. */
async function callFromGitHub(page: Page) {
	const data = '{}';
	const signature = createHmac('sha256', 'made up').update(data).digest('hex');
	const headers = {
		'content-type': 'application/json',
		'x-github-event': 'issues',
		'x-hub-signature-256': `sha256=${signature}`
	};
	expect((await page.request.post('/github', { data, headers })).status()).toBe(204);
}

test('a founder gives someone a role, and takes it back', async ({ page, browser }) => {
	const someone = nameFor(page, 'iris');
	const iris = await another(browser, page, 'iris');
	expect((await iris.goto('/moderation'))?.status()).toBe(403);

	await signIn(page, nameFor(page, 'founder'));
	await open(page, '/members');
	await main(page).getByRole('searchbox', { name: 'Find a member' }).fill(someone);
	await expect(main(page).getByRole('listitem')).toHaveCount(1);
	await menuOf(page, someone).selectOption('Moderator');
	const row = main(page).getByRole('listitem');
	await expect(row.getByRole('status')).toContainText(`${someone} now has the role “Moderator”.`);
	await isReadable(page, 'a role given');
	expect((await iris.goto('/moderation'))?.status()).toBe(200);

	await row.getByRole('button', { name: 'Undo' }).click();
	await expect(row.getByRole('status')).toContainText(`${someone} now has the role “Resident”.`);
	await expect(menuOf(page, someone)).toHaveValue('resident');
	await expect(menuOf(page, someone)).toBeFocused();
	await expect(row.getByRole('button', { name: 'Undo' })).toHaveCount(0);
	expect((await iris.goto('/moderation'))?.status()).toBe(403);

	// Those who have a role, whatever their name.
	await main(page).getByRole('searchbox').fill('');
	await main(page).getByRole('search').getByRole('combobox').selectOption('Founder');
	await expect(page).toHaveURL('/members?role=founder');
	const me = main(page)
		.getByRole('listitem')
		.filter({ hasText: `${nameFor(page, 'founder')} (you)` });
	await expect(me).toContainText('A founder’s role can’t be changed here.');
	await expect(me.getByRole('combobox')).toHaveCount(0);

	await open(page, '/settings/activity');
	await expect(main(page)).toContainText(`Role of ${someone}: Resident → Moderator`);
	await expect(main(page)).toContainText(`Role of ${someone}: Moderator → Resident`);
});

test('to make someone a founder is asked twice', async ({ page, browser }) => {
	const someone = nameFor(page, 'milo');
	const milo = await another(browser, page, 'milo');
	await signIn(page, nameFor(page, 'founder'));
	await open(page, `/members?q=${someone}`);
	const row = main(page).getByRole('listitem');
	await menuOf(page, someone).selectOption('Founder');
	const question = row.getByRole('group', { name: `Make ${someone} a founder?` });
	await expect(question).toBeFocused();
	// Nothing changed yet, and the menu says so.
	await expect(menuOf(page, someone)).toHaveValue('resident');
	await page.keyboard.press('Escape');
	await expect(question).toHaveCount(0);
	await expect(menuOf(page, someone)).toBeFocused();

	await menuOf(page, someone).selectOption('Founder');
	await question.getByRole('button', { name: 'Yes, make a founder' }).click();
	await expect(row.getByRole('status')).toContainText('now has the role “Founder”.');
	await expect(row.getByRole('button')).toHaveCount(0);
	await expect(row.getByRole('combobox')).toHaveCount(0);
	expect((await milo.goto('/members'))?.status()).toBe(200);
});

test('arrows on a closed menu only save where they stop', async ({ page, browser }) => {
	const someone = nameFor(page, 'vera');
	await another(browser, page, 'vera');
	await signIn(page, nameFor(page, 'founder'));
	await open(page, `/members?q=${someone}`);
	const menu = menuOf(page, someone);
	await menu.focus();
	await menu.press('ArrowDown');
	await menu.press('ArrowDown');
	await expect(main(page).getByRole('listitem').getByRole('status')).toContainText(
		'now has the role “QA team”.'
	);
	await open(page, '/settings/activity');
	await expect(main(page)).toContainText(`Role of ${someone}: Resident → QA team`);
	await expect(main(page)).not.toContainText(`Role of ${someone}: Resident → Tester`);
});

test('a right of a role is switched on, and off', async ({ page, browser }) => {
	const [first, second] = isPhone(page)
		? ['Change the status of a post', 'Decide about a post']
		: ['Moderation queue', 'Merge duplicates'];
	const qa = await another(browser, page, 'qa');
	const canDoIt = async () => {
		if (!isPhone(page)) return (await qa.goto('/moderation'))?.status() === 200;
		await open(qa, '/problems/14');
		return qa.locator('[data-opens="status"]').isVisible();
	};
	expect(await canDoIt()).toBe(false);

	await signIn(page, nameFor(page, 'founder'));
	await open(page, '/members/roles?role=qa');
	const one = main(page).getByRole('switch', { name: first, exact: true });
	const other = main(page).getByRole('switch', { name: second, exact: true });
	await expect(other).toBeDisabled();
	await expect(main(page)).toContainText(`Switch on “${first}” first.`);
	await one.click();
	await expect(one).toHaveAttribute('aria-checked', 'true');
	await expect(other).toBeEnabled();
	await other.click();
	await expect(other).toHaveAttribute('aria-checked', 'true');
	expect(await canDoIt()).toBe(true);

	// Without the first one, the second is nothing.
	await one.click();
	await expect(one).toHaveAttribute('aria-checked', 'false');
	await expect(other).toHaveAttribute('aria-checked', 'false');
	expect(await canDoIt()).toBe(false);
	await open(page, '/settings/activity');
	await expect(main(page)).toContainText(`QA team: “${first}” switched off`);
});

test('a setting is saved at once, and the login object answers', async ({ page }) => {
	const [title, before, after] = isPhone(page)
		? ['New accounts wait', 'Under 7 days old', 'Under 14 days old']
		: ['Posts in an hour', '10 posts', '20 posts'];
	await signIn(page, nameFor(page, 'founder'));
	await open(page, '/settings');
	const menu = main(page).getByRole('combobox', { name: title });
	const chosen = menu.locator('option:checked');
	await expect(chosen).toHaveText(before);
	await menu.selectOption(after);
	const said = main(page).getByRole('status').filter({ hasText: 'Saved.' });
	await expect(said).toBeVisible();
	await page.reload({ waitUntil: 'networkidle' });
	await expect(chosen).toHaveText(after);
	await menu.selectOption(before);
	await said.getByRole('button', { name: 'Undo' }).click();
	await expect(main(page).getByRole('status').filter({ hasText: 'Undone.' })).toBeVisible();
	await expect(chosen).toHaveText(after);
	await expect(menu).toBeFocused();
	await menu.selectOption(before);
	await expect(chosen).toHaveText(before);

	await expect(main(page)).toContainText('Up to date');
	await expect(main(page)).toContainText('Last one: 9 hours ago');
	await expect(main(page)).toContainText('Online');
	await main(page).getByRole('button', { name: 'Send me a test' }).click();
	await expect(main(page)).toContainText('Sent. Look at your local chat in Second Life.');
	await main(page).getByRole('link', { name: 'Activity log' }).click();
	await expect(main(page)).toContainText(`${title}: ${before} → ${after}`);
});

test('a founder connects the hub to GitHub, and disconnects it', async ({ page, browser }) => {
	test.skip(isPhone(page), 'there is one connection for the whole hub');
	// The hub waits a little between two looks at GitHub.
	test.setTimeout(90_000);
	await signIn(page, nameFor(page, 'founder'));
	// With a word that is not theirs, someone else's app is not taken.
	await open(page, '/settings/github/made?code=any&state=other');
	await expect(main(page).getByRole('alert')).toHaveText('It didn’t work. Try again.');

	await main(page).getByRole('button', { name: 'Connect GitHub' }).click();
	await page.waitForURL(/github=connected/);
	await page.waitForLoadState('networkidle');
	await expect(main(page)).toContainText('Connected to Aurora-Viewer/Made-Up');
	const button = main(page).getByRole('button', { name: 'Disconnect GitHub' });
	await button.click();
	const asking = main(page).getByRole('group', { name: /^Disconnect GitHub\?/ });
	await expect(asking).toBeFocused();
	await isReadable(page, 'asking before GitHub is disconnected');
	await page.keyboard.press('Escape');
	await expect(button).toBeFocused();

	// What the team says yes to has its issue there.
	await open(page, '/problems?q=parcel');
	await main(page).getByRole('link', { name: 'Media stream keeps playing' }).first().click();
	const team = page.getByRole('region', { name: 'For the team' });
	const here = page.locator('[aria-current="step"]');
	await team.getByRole('button', { name: 'Start fixing' }).click();
	const create = team.getByRole('button', { name: 'Create issue' });
	await expect(create).toBeFocused();
	await expect(team).toContainText('Create the GitHub issue now?');
	await create.click();
	await expect(team.getByRole('status')).toHaveText(
		'The team will do it, and the issue is on GitHub.'
	);
	await expect(here).toContainText('Planned');
	const issue = team.getByRole('link', { name: 'GitHub #' });
	await expect(issue).toHaveAttribute('href', /Aurora-Viewer\/Made-Up\/issues\/\d+$/);
	await isReadable(page, 'a post with its issue');
	await team.getByRole('button', { name: 'Undo' }).click();
	await expect(here).not.toContainText('Planned');
	await expect(team).toContainText('closed');

	// Or it is there already.
	await team.getByRole('button', { name: 'Start fixing' }).click();
	await team.getByRole('button', { name: 'It’s already on GitHub' }).click();
	const which = team.getByRole('textbox', { name: 'Which issue on GitHub?' });
	await which.fill('8');
	await team.getByRole('button', { name: 'Link it' }).click();
	await expect(team.getByRole('alert')).toHaveText(
		'Write the number or the address of an open issue.'
	);
	await which.fill('https://github.com/Aurora-Viewer/Made-Up/issues/7');
	await team.getByRole('button', { name: 'Link it' }).click();
	await expect(issue).toHaveText('GitHub #7');
	await team.getByRole('button', { name: 'Unlink from GitHub' }).click();
	await expect(issue).toHaveCount(0);
	await team.getByRole('button', { name: 'Undo' }).click();
	await expect(here).not.toContainText('Planned');

	// Many residents want it: the queue asks, and makes the issue too.
	const said = main(page).getByRole('status');
	const press = (name: string, where = page) =>
		main(where).getByRole('button', { name, exact: true }).click();
	const wanted = 'Group notices in their own tab';
	await open(page, '/moderation');
	await bring(page, wanted);
	await isReadable(page, 'a post that many residents want');
	await press('Not yet');
	await expect(said).toHaveText(`“${wanted}” waits for more votes.`);
	await press('Undo');
	await expect(said).toHaveText('Undone.');
	await bring(page, wanted);
	await press('Accept idea');
	await expect(create).toHaveCount(0);
	await expect(main(page)).toContainText('Create the GitHub issue now?');
	await expect(main(page).getByRole('button', { name: 'Create issue' })).toBeFocused();
	await main(page).getByRole('link', { name: 'Cancel' }).click();
	await expect(main(page).getByRole('button', { name: 'Accept idea' })).toBeFocused();

	// Without JavaScript too.
	const manager = await another(browser, page, 'manager', false);
	await manager.goto('/moderation');
	await bring(manager, wanted);
	await press('Accept idea', manager);
	await press('Create issue', manager);
	await expect(main(manager).getByRole('status')).toHaveText(
		`The team will do “${wanted}”, and its issue is on GitHub.`
	);
	await press('Undo', manager);
	await expect(main(manager).getByRole('status')).toHaveText('Undone.');
	await manager.context().close();

	// Someone closed its issue there: the residents hear why, or it is done after all.
	const dropped = 'Water looks pixelated far away';
	await open(page, '/problems?q=pixelated');
	await main(page).getByRole('link', { name: dropped }).first().click();
	await team.getByRole('button', { name: 'Start fixing' }).click();
	await team.getByRole('button', { name: 'It’s already on GitHub' }).click();
	await which.fill('9');
	await team.getByRole('button', { name: 'Link it' }).click();
	await expect(issue).toHaveText('GitHub #9');
	await callFromGitHub(page);
	const reason = main(page).getByRole('textbox', { name: 'Why not? Everyone reads this.' });
	await expect(async () => {
		await page.reload();
		await expect(team).toContainText('closed', { timeout: 500 });
	}).toPass();
	await open(page, '/moderation');
	await bring(page, dropped);
	await isReadable(page, 'a post whose issue was closed');
	await press('Say not planned');
	await expect(main(page).getByRole('alert')).toHaveText('Write a sentence, so people understand.');
	await expect(reason).toBeFocused();
	await reason.fill('The server decides this.');
	await press('Say not planned');
	await expect(said).toHaveText(
		`“${dropped}” is marked as not planned. Whoever follows it is told why.`
	);
	await press('Undo');
	await expect(said).toHaveText('Undone.');
	await bring(page, dropped);
	await press('Do it after all');
	await expect(said).toHaveText(`The issue of “${dropped}” is open again on GitHub.`);

	await open(page, '/settings');
	await button.click();
	await asking.getByRole('button', { name: 'Yes, disconnect' }).click();
	await expect(main(page)).toContainText('Disconnected.');
	await expect(main(page).getByRole('button', { name: 'Connect GitHub' })).toBeVisible();
	await main(page).getByRole('link', { name: 'Activity log' }).click();
	await expect(main(page)).toContainText('Connected GitHub: Aurora-Viewer/Made-Up');
	await expect(main(page)).toContainText('Disconnected GitHub: Aurora-Viewer/Made-Up');
	await open(page, '/problems?q=parcel');
	await main(page).getByRole('link', { name: 'Media stream keeps playing' }).first().click();
	await expect(team).toBeVisible();
	await expect(team.getByRole('button', { name: 'Start fixing' })).toHaveCount(0);
});

/** Posts an idea, with a picture or without. Gives its address. */
async function suggest(page: Page, title: string, text: string, colour?: string) {
	await open(page, `/post?${new URLSearchParams({ kind: 'idea', title, step: '2' }).toString()}`);
	await write(page.getByRole('textbox', { name: 'Describe your idea' }), text);
	if (colour) {
		const chosen = await picture(page, 'mine.png', colour);
		await page.locator('input[type="file"]').setInputFiles(chosen);
	}
	await page.getByRole('button', { name: 'Post my idea' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	return new URL(page.url()).pathname;
}

/** The AI looks at what a resident wrote, by itself, and a moderator decides. */
async function decideWhatItSaw(page: Page, browser: Browser) {
	const resident = await another(browser, page, 'peddler');
	const spam = 'Free Linden dollars for purple goats';
	const adult = 'A bare skin painter for marble statues';
	const french = 'Le tapis volant penche vers le lac';
	const sold = await suggest(resident, spam, 'Come to **my casino**.');
	const shown = await suggest(resident, adult, 'To see what I do.', '#c98a5a');
	const said = await suggest(resident, french, 'Il penche **un peu plus** à chaque fois.');

	// Nothing on the hub waits for it, so this does.
	const moderator = await another(browser, page, 'moderator.looks');
	const read = main(moderator).getByRole('link', { name: 'Read it in English' });
	await expect(async () => {
		await open(moderator, said);
		await expect(read).toBeVisible({ timeout: 500 });
	}).toPass({ timeout: 45_000 });
	await read.click();
	const heading = moderator.getByRole('heading', { level: 1 });
	await expect(heading).toHaveText('The flying carpet leans to one side');
	await expect(main(moderator)).toContainText('It leans a little more after each teleport.');
	await expect(main(moderator)).toContainText('Translated by AI');
	await expect(moderator).toHaveURL(`${said}?english=yes`);
	await isReadable(moderator, 'a post in English');
	await moderator.reload();
	await main(moderator).getByRole('link', { name: 'Read the original' }).click();
	await expect(heading).toHaveText(french);

	// Its own author gets nothing of it, not in what the page is made of either.
	await open(resident, `${said}?english=yes`);
	await expect(resident.getByRole('heading', { level: 1 })).toHaveText(french);
	for (const address of [said, sold]) {
		const data = await (await resident.request.get(`${address}/__data.json?english=yes`)).text();
		expect(data).toContain('peddler');
		expect(data).not.toMatch(/flying carpet|sells something/);
	}

	await open(moderator, '/moderation');
	await bring(moderator, spam);
	const card = main(moderator).locator('section');
	await expect(card).toContainText('May be spam');
	await expect(card).toContainText('It sells something that has nothing to do with the viewer.');
	await expect(card).toContainText('Suggested by AI');
	await isReadable(moderator, 'what may be spam');
	await card.getByRole('button', { name: 'Hide this post' }).click();
	await expect(main(moderator).getByRole('status')).toContainText(`“${spam}” is hidden.`);
	const visitor = await browser.newContext();
	expect((await visitor.request.get(sold)).status()).toBe(404);
	await main(moderator).getByRole('button', { name: 'Undo' }).click();
	await expect(main(moderator).getByRole('status')).toHaveText('Undone.');
	expect((await visitor.request.get(sold)).status()).toBe(200);
	await bring(moderator, spam);
	await card.getByRole('button', { name: 'It’s fine' }).click();
	await expect(main(moderator).getByRole('status')).toContainText('You won’t be asked again.');

	await bring(moderator, adult);
	await expect(card).toContainText('A picture may be for adults');
	await isDrawn(card.getByRole('link', { name: 'Open picture 1 of 1 in full' }).locator('img'));
	await isReadable(moderator, 'a picture that may be for adults');

	// Without JavaScript too.
	const plain = await another(browser, page, 'moderator.plain', false);
	await plain.goto('/moderation');
	await bring(plain, adult);
	await main(plain).getByRole('button', { name: 'Mark it 18+' }).click();
	await expect(main(plain).getByRole('status')).toContainText('is marked 18+.');
	await open(resident, shown);
	await expect(main(resident)).toContainText('Adult content');
}

test('a founder connects the AI, and it finds what the words do not', async ({ page, browser }) => {
	test.skip(isPhone(page), 'there is one connection for the whole hub');
	test.setTimeout(120_000);
	await signIn(page, nameFor(page, 'founder'));
	await open(page, '/settings');
	const key = main(page).getByLabel('Key of the team’s Anthropic account');
	const connect = main(page).getByRole('button', { name: 'Connect', exact: true });
	await key.fill('sk-ant-wrong-key-here');
	await connect.click();
	await expect(main(page).getByRole('alert')).toContainText('Anthropic refuses this key.');
	await key.fill('sk-ant-made-up-key');
	await connect.click();
	await expect(main(page)).toContainText('Connected, with the key that ends in -key');
	await expect(main(page).getByLabel('Most to spend on AI in a month')).toHaveValue('20');
	await isReadable(page, 'the settings with the AI');
	// Read at once: what the other tests do comes over it.
	await open(page, '/settings/activity');
	await expect(main(page)).toContainText('Connected the AI');

	// No word in common.
	await open(page, '/post');
	await main(page)
		.getByRole('textbox', { name: 'Describe it in a few words' })
		.fill('My laptop gets really loud');
	await expect(main(page)).toContainText('Looking for the same thing in other words');
	const found = main(page).getByRole('listitem').filter({ hasText: 'Fans spin up' });
	await expect(found).toContainText('Suggested by AI');
	await expect(found).toContainText('the computer works hard while the window is hidden');
	await isReadable(page, 'a post that the AI found');
	// It is asked once, as for one that the words find.
	await main(page).getByRole('button', { name: 'None of these: go on' }).click();
	await expect(main(page)).toContainText('Before you go on: is it this one?');
	await expect(main(page)).toContainText('Suggested by AI');

	await decideWhatItSaw(page, browser);

	await open(page, '/settings');
	const button = main(page).getByRole('button', { name: 'Disconnect AI' });
	await button.click();
	const asking = main(page).getByRole('group', { name: /^Disconnect the AI\?/ });
	await expect(asking).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(button).toBeFocused();
	await button.click();
	await asking.getByRole('button', { name: 'Yes, disconnect' }).click();
	await expect(main(page)).toContainText('The AI is disconnected.');
	await expect(key).toBeVisible();
	await main(page).getByRole('link', { name: 'Activity log' }).click();
	await expect(main(page)).toContainText('Disconnected the AI');
});

test('a call that GitHub did not sign is refused', async ({ request }) => {
	const headers = { 'x-github-event': 'issues' };
	expect((await request.post('/github', { data: {}, headers })).status()).toBe(401);
	const signed = { ...headers, 'x-hub-signature-256': 'sha256=made-up' };
	expect((await request.post('/github', { data: {}, headers: signed })).status()).toBe(401);
});

test('only founders open these pages', async ({ page }) => {
	await open(page, '/members');
	await expect(page).toHaveURL('/sign-in?to=%2Fmembers');
	await signIn(page, nameFor(page, 'manager'));
	for (const address of ['/members', '/members/roles', '/settings', '/settings/activity']) {
		expect((await page.goto(address))?.status(), address).toBe(403);
	}
	// Nor where GitHub sends a founder back.
	for (const address of ['/settings/github/made?code=any', '/settings/github/chosen']) {
		expect((await page.request.get(address)).status(), address).toBe(403);
	}
	// Not by sending what a founder's page sends either.
	const origin = new URL(page.url()).origin;
	for (const [address, form] of [
		['/members?/role', { id: 'a0000000-0000-4000-8000-000000000001', to: 'founder', sure: 'yes' }],
		['/members/roles?/right&role=manager&right=approve-posts', { wanted: 'no' }],
		['/settings?/set', { name: 'hold-days', value: '0' }],
		['/settings?/test', { any: '' }],
		['/settings?/disconnect', { sure: 'yes' }],
		['/settings?/connectAi', { key: 'sk-ant-made-up-key' }],
		['/settings?/disconnectAi', { sure: 'yes' }],
		['/settings?/compare', { sure: 'yes' }],
		['/settings?/stopComparing', { any: '' }]
	] as const) {
		const answer = await page.request.post(address, { form, headers: { origin } });
		expect(answer.status(), address).toBe(403);
	}
});

test('it all works without JavaScript', async ({ page, browser }) => {
	const someone = nameFor(page, 'nils');
	await another(browser, page, 'nils');
	const founder = await another(browser, page, 'founder', false);
	await founder.goto(`/members?q=${someone}`);
	const row = main(founder).getByRole('listitem');
	await menuOf(founder, someone).selectOption('Founder');
	await row.getByRole('button', { name: 'Save' }).click();
	await row.getByRole('link', { name: 'Cancel' }).click();
	await expect(founder).toHaveURL(`/members?q=${someone}`);
	await menuOf(founder, someone).selectOption('Tester');
	await row.getByRole('button', { name: 'Save' }).click();
	await expect(row.getByRole('status')).toContainText(`${someone} now has the role “Tester”.`);
	await expect(menuOf(founder, someone)).toHaveValue('tester');
	await row.getByRole('button', { name: 'Undo' }).click();
	await expect(menuOf(founder, someone)).toHaveValue('resident');

	await founder.goto('/settings');
	await main(founder).getByRole('button', { name: 'Send me a test' }).click();
	await expect(main(founder)).toContainText('Sent. Look at your local chat in Second Life.');
});
