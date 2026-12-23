import { expect, test, type Page } from '@playwright/test';
import { another, connectGitHub, isReadable, open, signIn } from '../open.ts';

// The issues of a task and of an epic. There is one connection to GitHub for the whole hub.

const main = (page: Page) => page.getByRole('main');
const status = (page: Page) => main(page).getByRole('status');
const press = (page: Page, name: string) =>
	main(page).getByRole('button', { name, exact: true }).click();
const follow = (page: Page, name: string) =>
	main(page).getByRole('link', { name, exact: true }).click();
/** The number of its issue, which leads to it. */
const number = (page: Page) => main(page).getByRole('link', { name: /^#\d+$/ });

/** At once on a computer and on a phone. */
async function look(page: Page, what: string) {
	await isReadable(page, what);
	await page.setViewportSize({ width: 390, height: 844 });
	await isReadable(page, `${what}, on a phone`);
	await page.setViewportSize({ width: 1440, height: 900 });
}

async function start(page: Page, address: string, field: string, title: string) {
	await open(page, address);
	await main(page).getByRole('textbox', { name: field }).fill(title);
	await page.keyboard.press('Enter');
}

async function addTask(page: Page, title: string) {
	await start(page, '/tasks', 'Write a new task', title);
	await expect(status(page)).toContainText('is in the backlog.');
	await follow(page, 'Open it');
	await expect(main(page).getByRole('heading', { level: 1, name: title })).toBeVisible();
	await page.waitForLoadState('networkidle');
	return new URL(page.url()).pathname;
}

test('a task and an epic get their issue on GitHub', async ({ page, browser }) => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1440, height: 900 });
	await signIn(page, 'manager.planned');
	const quiet = await addTask(page, 'Tune the paper trumpets');
	// Nothing is said of GitHub while the hub is not connected to it.
	await expect(main(page)).not.toContainText('GitHub');
	const founder = await another(browser, page, 'founder.planned');
	await connectGitHub(founder, true);

	// A manager is asked once.
	await open(page, quiet);
	await follow(page, 'Create the GitHub issue');
	await expect(page).toHaveURL(/ask=issue$/);
	await expect(main(page)).toContainText('Create the GitHub issue now?');
	await expect(main(page).getByRole('button', { name: 'Create issue' })).toBeFocused();
	await look(page, 'creating the issue of a task');
	await follow(page, 'Cancel');
	const opener = main(page).getByRole('link', { name: 'Create the GitHub issue' });
	await expect(opener).toBeFocused();
	await opener.click();
	await press(page, 'Create issue');
	await expect(number(page)).toBeVisible();
	await expect(status(page).filter({ hasText: 'on GitHub' })).toHaveText('Its issue is on GitHub.');
	await expect(opener).toHaveCount(0);
	await look(page, 'a task with its issue');
	const first = await number(page).textContent();

	// It can be taken back, and it is the same one when they change their mind.
	await press(page, 'Undo');
	await expect(main(page)).toContainText('It has no issue on GitHub any more.');
	await expect(main(page)).toContainText('closed');
	await opener.click();
	await press(page, 'Create issue');
	await expect(number(page)).toHaveText(first ?? '');

	// Done, its issue is closed with it.
	const column = main(page).getByRole('combobox', { name: 'Column' });
	await column.selectOption({ label: 'Done' });
	await expect(main(page)).toContainText('It’s now in “Done”.');
	await expect(main(page)).toContainText('closed');
	await column.selectOption({ label: 'In progress' });
	await expect(main(page)).not.toContainText('closed');

	// A developer links one that is there, and only once.
	const developer = await another(browser, page, 'developer.planned');
	const loud = await addTask(developer, 'Fold the silk accordions');
	await expect(developer.getByRole('link', { name: 'Create the GitHub issue' })).toHaveCount(0);
	await follow(developer, 'Link to GitHub');
	const field = main(developer).getByRole('textbox', { name: 'Which issue on GitHub?' });
	await field.fill(first ?? '');
	await press(developer, 'Link it');
	await expect(main(developer).getByRole('alert')).toHaveText(
		/^Task \d+ already has this issue\.$/
	);
	await look(developer, 'an issue that another task has');
	await field.fill('#7');
	await press(developer, 'Link it');
	await expect(number(developer)).toHaveText('#7');
	await press(developer, 'Unlink from GitHub');
	await expect(main(developer)).toContainText('It has no issue on GitHub any more.');
	await expect(number(developer)).toHaveCount(0);

	// The epic, by who manages epics.
	await start(page, '/tasks/epics', 'Start a new epic', 'A travelling orchestra');
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('A travelling orchestra');
	const epic = new URL(page.url()).pathname;
	await page.waitForLoadState('networkidle');
	await follow(page, 'Create the GitHub issue');
	await expect(main(page)).toContainText('Create the GitHub issue now?');
	await look(page, 'creating the issue of an epic');
	await press(page, 'Create issue');
	await expect(number(page)).toBeVisible();
	await expect(main(page)).toContainText('Its issue is on GitHub.');
	await expect(main(page).getByRole('button', { name: 'Undo' })).toBeFocused();
	await look(page, 'an epic with its issue');
	await open(developer, epic);
	await expect(number(developer)).toBeVisible();
	await expect(main(developer).getByRole('button', { name: 'Undo' })).toHaveCount(0);

	// During a freeze, a manager waits. A founder goes on, and is asked.
	await open(founder, '/settings');
	const freeze = main(founder).getByLabel('Bugfix freeze', { exact: true });
	await freeze.selectOption({ label: 'No end date' });
	await expect(main(founder)).toContainText('Saved.');
	await open(page, `${loud}?ask=issue`);
	await expect(main(page)).toContainText(
		'It isn’t labelled fix or performance: it waits until the freeze ends.'
	);
	await expect(main(page).getByRole('button', { name: 'Create issue' })).toHaveCount(0);
	await look(page, 'a task that waits for the end of the freeze');
	await open(founder, `${loud}?ask=issue`);
	await expect(main(founder)).toContainText('There’s a bugfix freeze, and this isn’t labelled');
	await press(founder, 'Create it anyway');
	await expect(number(founder)).toBeVisible();
	await open(founder, '/settings/activity');
	await expect(main(founder)).toContainText(
		/Created the GitHub issue #\d+ in spite of the bugfix freeze\s+Fold the silk accordions/
	);
	await open(founder, '/settings');
	await freeze.selectOption({ index: 0 });
	await expect(main(founder)).toContainText('Saved.');

	// Given to someone GitHub does not know, it says so. They read its number in their list.
	await open(page, loud);
	await main(page).getByRole('combobox', { name: 'Priority' }).selectOption({ label: 'High' });
	await expect(main(page)).toContainText('Saved.');
	const who = main(page).getByRole('combobox', { name: 'Who does it' });
	const them = who.locator('option').filter({ hasText: 'developer.planned' });
	await who.selectOption(await them.getAttribute('value'));
	await expect(main(page)).toContainText('hasn’t linked a GitHub account');
	await look(page, 'a task whose holder GitHub does not know');
	await open(developer, loud);
	await expect(main(developer).getByRole('link', { name: /^Link your GitHub/ })).toBeVisible();
	await open(developer, '/work');
	const line = main(developer).getByRole('article', { name: 'Fold the silk accordions' });
	await expect(line.getByRole('link', { name: /^#\d+$/ })).toBeVisible();
	await look(developer, 'my work, with the issue of a task');

	// Without JavaScript too.
	const plain = await another(browser, page, 'manager.plain', false);
	await plain.goto('/tasks');
	await main(plain).getByRole('textbox', { name: 'Write a new task' }).fill('Oil the glass harps');
	await main(plain).getByRole('textbox', { name: 'Write a new task' }).press('Enter');
	await follow(plain, 'Open it');
	await follow(plain, 'Create the GitHub issue');
	await press(plain, 'Create issue');
	await expect(number(plain)).toBeVisible();
	await press(plain, 'Undo');
	await expect(main(plain)).toContainText('It has no issue on GitHub any more.');

	await connectGitHub(founder, false);
});
