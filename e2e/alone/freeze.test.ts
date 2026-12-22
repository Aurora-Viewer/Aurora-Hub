import { expect, test, type Browser, type Page } from '@playwright/test';
import { bring, isReadable, open, signIn } from '../open.ts';

// The bugfix freeze is for the whole hub: it stops what the other tests start.

test.describe.configure({ mode: 'serial' });

const main = (page: Page) => page.getByRole('main');
const strip = (page: Page) => page.getByRole('complementary', { name: 'Bugfix freeze' });
const team = (page: Page) => page.getByRole('region', { name: 'For the team' });
const labels = (page: Page) => page.getByRole('region', { name: 'Labels' });
const press = (page: Page, name: string) =>
	team(page).getByRole('button', { name, exact: true }).click();

async function visit(browser: Browser, name: string, locale = 'en-US') {
	const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale });
	const page = await context.newPage();
	await signIn(page, name);
	return page;
}

async function openPost(page: Page, title: string) {
	await open(page, `/problems?q=${encodeURIComponent(title)}`);
	await main(page).getByRole('link', { name: title }).first().click();
	await expect(team(page)).toBeVisible();
}

async function connect(page: Page, isWanted: boolean) {
	await open(page, '/settings');
	if (isWanted) {
		await main(page).getByRole('button', { name: 'Connect GitHub' }).click();
		await page.waitForURL(/github=connected/);
		return page.waitForLoadState('networkidle');
	}
	await main(page).getByRole('button', { name: 'Disconnect GitHub' }).click();
	await main(page).getByRole('button', { name: 'Yes, disconnect' }).click();
	await expect(main(page)).toContainText('Disconnected.');
}

test('during a freeze, only some posts start', async ({ browser }) => {
	const founder = await visit(browser, 'founder.freeze');
	const developer = await visit(browser, 'developer.freeze');
	await connect(founder, true);
	const title = 'Emoji show as empty squares in profiles';

	// Labels, one press each.
	await openPost(founder, title);
	await expect(labels(founder)).toContainText('None yet');
	await labels(founder).getByRole('button', { name: 'Change the labels' }).click();
	const feature = labels(founder).getByRole('button', { name: 'feature' });
	await expect(feature).toHaveAttribute('aria-pressed', 'false');
	await feature.click();
	await expect(feature).toHaveAttribute('aria-pressed', 'true');
	await isReadable(founder, 'choosing labels');
	await labels(founder).getByRole('button', { name: 'Done' }).click();
	await expect(labels(founder).getByRole('list', { name: 'Labels' })).toHaveText('feature');
	await expect(labels(founder).getByRole('button', { name: 'Change the labels' })).toBeFocused();

	// The freeze: chosen in a menu, saved at once.
	await open(founder, '/settings');
	const menu = main(founder).getByLabel('Bugfix freeze', { exact: true });
	await menu.selectOption({ index: 1 });
	await expect(main(founder)).toContainText('Saved.');
	await expect(strip(founder)).toContainText(/until Thu, .+: only fix or performance\./);
	await expect(strip(founder).getByRole('button')).toHaveCount(0);
	await main(founder).getByRole('button', { name: 'Undo' }).click();
	await expect(strip(founder)).toHaveCount(0);
	await menu.selectOption({ label: 'No end date' });
	await expect(strip(founder)).toHaveText(/^\s*Bugfix freeze: only fix or performance\.\s*$/);
	const kinds = main(founder).getByRole('form', { name: 'What goes on during a freeze' });
	await kinds.getByRole('button', { name: 'performance' }).click();
	await expect(strip(founder)).toContainText('only fix.');
	await expect(kinds.getByRole('button', { name: 'fix' })).toHaveAttribute('aria-disabled', 'true');
	await kinds.getByRole('button', { name: 'performance' }).click();
	await expect(strip(founder)).toContainText('only fix or performance.');
	await isReadable(founder, 'the settings during a freeze');

	// The others wait, and read why.
	await openPost(developer, title);
	const start = team(developer).getByRole('button', { name: 'Start fixing' });
	await expect(start).toHaveAttribute('aria-disabled', 'true');
	await expect(start).toHaveAccessibleDescription(
		'It isn’t labelled fix or performance: it waits until the freeze ends.'
	);
	await expect(strip(developer).getByRole('button')).toHaveCount(0);
	await labels(developer).getByRole('button', { name: 'Change the labels' }).click();
	await expect(labels(developer).getByRole('button', { name: 'fix' })).toHaveAttribute(
		'aria-disabled',
		'true'
	);
	await expect(labels(developer)).toContainText(
		'During the bugfix freeze, only a founder can add fix or performance.'
	);
	await isReadable(developer, 'a post that waits for the end of the freeze');

	// A founder is asked, and can go on.
	await openPost(founder, title);
	await press(founder, 'Start fixing');
	await expect(team(founder)).toContainText(
		'There’s a bugfix freeze, and this post isn’t labelled'
	);
	await isReadable(founder, 'starting a post in spite of the freeze');
	await press(founder, 'Create it anyway');
	await expect(team(founder).getByRole('status')).toHaveText(
		'The team will do it, and the issue is on GitHub.'
	);
	await open(founder, '/settings/activity');
	await expect(main(founder)).toContainText(
		/Created the GitHub issue.* in spite of the bugfix freeze/
	);
	await expect(main(founder)).toContainText('Turned on the bugfix freeze');

	// The queue says the same.
	const wanted = 'Sort the friends list by last seen';
	await open(developer, '/moderation');
	await bring(developer, wanted);
	await expect(main(developer).getByRole('button', { name: 'Accept idea' })).toHaveAttribute(
		'aria-disabled',
		'true'
	);
	await isReadable(developer, 'a post of the queue that waits for the end of the freeze');
	await open(founder, '/moderation');
	await bring(founder, wanted);
	await main(founder).getByRole('button', { name: 'Accept idea' }).click();
	await expect(main(founder).getByRole('button', { name: 'Create it anyway' })).toBeFocused();

	// It ends from any page, and starts again with Undo.
	await strip(founder).getByRole('button', { name: 'End it' }).click();
	await expect(strip(founder)).toContainText('The bugfix freeze is over.');
	await strip(founder).getByRole('button', { name: 'Undo' }).click();
	await expect(strip(founder)).toContainText('only fix or performance.');
	await strip(founder).getByRole('button', { name: 'End it' }).click();
	await expect(strip(founder)).toContainText('The bugfix freeze is over.');
	await open(founder, '/problems');
	await expect(strip(founder)).toHaveCount(0);
	await connect(founder, false);
	await Promise.all([founder, developer].map((page) => page.context().close()));
});

test('the project manager edits the list of labels', async ({ browser }) => {
	const manager = await visit(browser, 'manager.labels');
	const moderator = await visit(browser, 'moderator.labels');
	await openPost(manager, 'Clock in the top bar');
	const list = manager.getByRole('region', { name: 'Edit the list' });
	await labels(manager).getByRole('button', { name: 'Change the labels' }).click();
	await labels(manager).getByRole('button', { name: 'Edit the list' }).click();
	const field = list.getByRole('textbox', { name: 'New label' });
	await expect(field).toBeFocused();
	await field.fill('Chat');
	await field.press('Enter');
	await expect(list.getByRole('alert')).toHaveText('This one is there already.');
	await isReadable(manager, 'a label that is there already');
	await field.fill('Snapshot studio');
	await field.press('Enter');
	await expect(field).toHaveValue('');
	const remove = list.getByRole('button', { name: 'Remove “snapshot-studio”' });
	await expect(remove).toBeVisible();

	// Everyone who chooses labels has it, and cannot edit the list.
	await openPost(moderator, 'Clock in the top bar');
	await labels(moderator).getByRole('button', { name: 'Change the labels' }).click();
	const theirs = labels(moderator).getByRole('button', { name: 'snapshot-studio' });
	await theirs.click();
	await expect(theirs).toHaveAttribute('aria-pressed', 'true');
	await expect(labels(moderator).getByRole('button', { name: 'Edit the list' })).toHaveCount(0);

	await remove.click();
	await expect(list).toContainText('Remove “snapshot-studio”? The posts that have it lose it.');
	await expect(list.getByRole('button', { name: 'Yes, remove it' })).toBeFocused();
	await list.getByRole('button', { name: 'Yes, remove it' }).click();
	await expect(remove).toHaveCount(0);
	await list.getByRole('button', { name: 'Back' }).click();
	await labels(manager).getByRole('button', { name: 'Done' }).click();
	await expect(labels(manager)).toContainText('None yet');
	await Promise.all([manager, moderator].map((page) => page.context().close()));
});

for (const locale of ['fr', 'ja']) {
	test(`labels and the freeze can be read in ${locale}`, async ({ browser }) => {
		const page = await visit(browser, `founder.freeze${locale}`, locale);
		await open(page, '/settings');
		await page.locator('#freeze').selectOption({ index: 1 });
		await expect(page.locator('aside')).toBeVisible();
		for (const width of [1440, 390]) {
			await page.setViewportSize({ width, height: 900 });
			await open(page, '/settings');
			await isReadable(page, `the settings during a freeze, ${String(width)} px`);
			await open(page, '/problems/14');
			await page.locator('.change').click();
			await isReadable(page, `choosing labels, ${String(width)} px`);
			await page.locator('section[aria-labelledby="labels-title"] .buttons button').nth(1).click();
			await isReadable(page, `the list of labels, ${String(width)} px`);
		}
		await page.locator('aside form button').click();
		await expect(page.locator('aside form input')).not.toHaveValue('off');
		await page.context().close();
	});
}
