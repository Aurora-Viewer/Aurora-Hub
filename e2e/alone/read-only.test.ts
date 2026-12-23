import { expect, test, type Browser, type Page } from '@playwright/test';
import { askCode, CODE, isReadable, open, ready, signIn, write } from '../open.ts';

// The switch that lets residents only read is for the whole hub.

test.describe.configure({ mode: 'serial' });

const main = (page: Page) => page.getByRole('main');
const strip = (page: Page) => page.getByRole('complementary', { name: 'Maintenance' });
const control = (page: Page) =>
	main(page).getByRole('switch', { name: 'Maintenance: read-only for residents' });
const field = (page: Page) => page.getByRole('textbox', { name: 'Add a comment' });
const send = (page: Page) => page.getByRole('button', { name: 'Comment', exact: true });
const FOR_THEM =
	'Maintenance: the hub is read-only for now. You can look around, but not post, vote or comment yet.';

async function visit(browser: Browser, name?: string, locale = 'en-US') {
	const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale });
	const page = await context.newPage();
	if (name) await signIn(page, name);
	return page;
}

async function turn(founder: Page, on: boolean) {
	await open(founder, '/settings');
	await expect(control(founder)).toHaveAttribute('aria-checked', String(!on));
	await control(founder).click();
	await expect(control(founder)).toHaveAttribute('aria-checked', String(on));
	await expect(strip(founder)).toHaveCount(on ? 1 : 0);
}

test('residents only read while the switch is on', async ({ browser, baseURL }) => {
	test.setTimeout(120_000);
	const founder = await visit(browser, 'founder.readonly');
	const resident = await visit(browser, 'reader.readonly');

	// Before: a comment of theirs, a request, and two pages where they are writing.
	await open(resident, '/problems/14');
	const address = new URL(resident.url()).pathname;
	await write(field(resident), 'Here before the maintenance.');
	await send(resident).click();
	await expect(resident.getByText('Thanks! Your comment is posted.')).toBeVisible();
	await write(field(resident), 'Half a comment');
	const second = await resident.context().newPage();
	await open(second, '/contact?topic=question&subject=Before');
	await write(main(second).getByRole('textbox', { name: 'Your message' }), 'A question.');
	await main(second).getByRole('button', { name: 'Send to the team' }).click();
	await expect(second).toHaveURL(/\/requests\/\d+$/);
	const request = new URL(second.url()).pathname;
	await open(second, '/post?kind=problem&title=Clouds+flicker+at+noon&step=2');
	const details = main(second).getByRole('textbox', { name: 'What happened?' });
	await write(details, 'They flicker.');

	// And one without JavaScript.
	const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await plain.goto('/sign-in');
	await askCode(plain, 'plain.readonly');
	await plain.getByLabel('Your 6-digit code').fill(CODE);
	await plain.getByRole('button', { name: 'Sign in', exact: true }).click();
	await plain.goto(address);
	await field(plain).fill('Typed in a plain page');

	await turn(founder, true);
	await expect(strip(founder)).toHaveText(
		/^\s*Maintenance: the hub is read-only for residents\.\s*$/
	);
	await isReadable(founder, 'the settings during a maintenance');

	// What they were writing does not go, and stays.
	await send(resident).click();
	await expect(main(resident).getByRole('alert')).toHaveText(FOR_THEM);
	await resident.getByRole('button', { name: 'Follow this problem' }).click();
	await expect(strip(resident)).toHaveCount(1);
	await expect(field(resident)).toHaveText('Half a comment');
	await main(second).getByRole('button', { name: 'Post my problem' }).click();
	await expect(main(second).getByRole('alert')).toHaveText(FOR_THEM);
	await expect(details).toHaveText('They flicker.');

	await send(plain).click();
	await expect(main(plain).getByRole('alert')).toHaveText(FOR_THEM);
	await expect(field(plain)).toHaveValue('Typed in a plain page');
	await plain.context().close();

	// Then every page says so, once, and offers nothing that would be refused.
	await open(resident, address);
	await expect(strip(resident)).toContainText(FOR_THEM);
	await expect(field(resident)).toHaveCount(0);
	await expect(main(resident).getByRole('button', { name: /^Me too/ })).toHaveCount(0);
	await expect(main(resident)).toContainText(/Me too, \d+ residents?/);
	await expect(main(resident).getByRole('button', { name: 'Edit your comment' })).toHaveCount(0);
	await isReadable(resident, 'a post during a maintenance');
	const post = resident.getByRole('banner').getByRole('link', { name: /^Post/ });
	const contact = resident.getByRole('link', { name: 'Contact the team' });
	for (const [where, words] of [
		['/problems', 'What’s going on?'],
		['/post', 'You can’t post for now'],
		['/contact', 'You can’t write to the team here for now'],
		['/help', 'Help'],
		[request, 'Before']
	] as const) {
		await open(resident, where);
		await expect(strip(resident)).toHaveCount(1);
		await expect(main(resident)).toContainText(words);
		await expect(post).toHaveCount(0);
		await expect(contact).toHaveCount(0);
		await isReadable(resident, `${where} during a maintenance`);
	}
	await expect(main(resident).getByRole('textbox')).toHaveCount(0);
	await expect(main(resident).getByRole('button')).toHaveCount(0);

	// The server says no, whatever the page shows.
	const headers = { origin: baseURL ?? '', accept: 'application/json' };
	for (const [where, form] of [
		[`${address}?/vote`, { wanted: 'yes' }],
		[`${address}?/comment`, { body: 'Hello' }],
		['/post?/create&title=Clouds+flicker&step=2', { body: 'At noon' }],
		['/post?/same&title=Clouds+flicker&step=2', { body: 'At noon', same: '14' }],
		['/contact', { topic: 'question', subject: 'Hello', body: 'Hello' }],
		[`${request}?/say`, { body: 'Hello' }],
		[`${request}?/close`, {}],
		['/pull-requests?/ask', { number: '1' }]
	] as const) {
		const answer = await resident.request.post(where, {
			multipart: { ...form, nothing: '' },
			headers: { ...headers, 'x-sveltekit-action': 'true' }
		});
		const { type, status } = (await answer.json()) as { type: string; status: number };
		expect([type, status], where).toEqual(['failure', where.startsWith('/pull') ? 409 : 403]);
	}

	// What is theirs can still go.
	await open(resident, address);
	await main(resident).getByRole('button', { name: 'Remove your comment' }).click();
	await expect(main(resident)).toContainText('You removed this comment.');

	// A visitor is not sent to sign in for nothing. The testers and the team go on.
	const visitor = await visit(browser);
	await open(visitor, address);
	await expect(strip(visitor)).toContainText(FOR_THEM);
	await expect(main(visitor).getByRole('link', { name: /to comment|Me too/ })).toHaveCount(0);
	for (const name of ['tester.readonly', 'moderator.readonly']) {
		const page = await visit(browser, name);
		await open(page, address);
		await expect(strip(page)).toHaveText(/read-only for residents\.\s*$/);
		await ready(field(page));
		await write(field(page), `From ${name}`);
		await send(page).click();
		await expect(page.getByText('Thanks! Your comment is posted.')).toBeVisible();
		await main(page)
			.getByRole('button', { name: /^Me too/ })
			.click();
		await expect(page.getByText('Thanks! Your vote is counted.')).toBeVisible();
		await page.context().close();
	}

	await turn(founder, false);
	await open(founder, '/settings/activity');
	await expect(main(founder)).toContainText('Maintenance: read-only for residents');
	await open(resident, address);
	await expect(strip(resident)).toHaveCount(0);
	await ready(field(resident));
	await Promise.all([founder, resident, visitor].map((page) => page.context().close()));
});

for (const locale of ['fr', 'ja']) {
	test(`a maintenance can be read in ${locale}`, async ({ browser }) => {
		test.slow();
		const founder = await visit(browser, `founder.readonly${locale}`);
		const resident = await visit(browser, `reader.readonly${locale}`, locale);
		await turn(founder, true);
		for (const width of [1440, 390]) {
			await resident.setViewportSize({ width, height: 900 });
			for (const where of ['/problems', '/problems/14', '/post', '/contact']) {
				await open(resident, where);
				await expect(resident.locator('aside.box')).toBeVisible();
				await isReadable(resident, `${where}, ${String(width)} px`);
			}
		}
		await turn(founder, false);
		await Promise.all([founder, resident].map((page) => page.context().close()));
	});
}
