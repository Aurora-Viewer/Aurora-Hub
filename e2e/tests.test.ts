import { expect, test, type Page } from '@playwright/test';
import { another, isPhone, isReadable, nameFor, open, signIn, write } from './open.ts';

// The Test bench. Each test writes its own and asks its own people for it: a whole group would ask
// those of the other screen too.

const main = (page: Page) => page.getByRole('main');
const said = (page: Page) => main(page).getByRole('status');
const field = (page: Page, name: string) => main(page).getByRole('textbox', { name, exact: true });
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ });
const answers = (page: Page) => main(page).getByRole('region', { name: 'Answers' });

/** In the header, or in the menu of a phone. */
async function tab(page: Page) {
	if (isPhone(page)) await page.getByRole('button', { name: 'Menu' }).click();
	return page.getByRole('navigation').getByRole('link', { name: 'Tests' });
}

/** Writes a test for these people, who signed in before. Gives its address. */
async function addTest(page: Page, title: string, people: string[], address = '/tests/new') {
	await open(page, address);
	await field(page, 'What is there to try?').fill(title);
	await field(page, 'Step 1: What to do').fill('Open the big door.');
	for (const name of people) await main(page).getByRole('checkbox', { name }).check();
	await button(page, 'Send the test').click();
	await expect(page).toHaveURL(/\/tests\/\d+\?saved=yes$/);
	await expect(main(page).getByRole('heading', { level: 1, name: title })).toBeVisible();
	await page.waitForLoadState('networkidle');
	return new URL(page.url()).pathname;
}

async function answer(page: Page, verdict: string, words = '') {
	await main(page).getByText(verdict, { exact: true }).first().click();
	await expect(main(page).getByRole('radio', { name: verdict })).toBeChecked();
	if (words) await write(field(page, 'Say more (optional)'), words);
	await button(page, 'Send my answer').click();
}

test('a manager writes a test with its steps', async ({ browser, page }) => {
	const title = isPhone(page) ? 'Ring the copper bells' : 'Wind the garden clocks';
	const asked = nameFor(page, 'tester.writes');
	await another(browser, page, 'tester.writes');
	await signIn(page, nameFor(page, 'manager.writes'));
	await open(page, '/tests');
	await isReadable(page, 'the test bench');
	await link(page, 'New test').click();
	await expect(main(page).getByRole('heading', { level: 1, name: 'New test' })).toBeVisible();
	await page.waitForLoadState('networkidle');

	// Everything that is missing is said at once, and goes once it is typed.
	await button(page, 'Send the test').click();
	await expect(main(page)).toContainText('Give it a title.');
	await expect(main(page)).toContainText('Write at least one step.');
	await expect(main(page)).toContainText('Choose who tries it.');
	const name = field(page, 'What is there to try?');
	await expect(name).toBeFocused();
	await isReadable(page, 'a new test with nothing in it');
	await name.fill(title);
	await expect(main(page)).not.toContainText('Give it a title.');

	await field(page, 'Step 1: What to do').fill('Open the box.');
	await field(page, 'Expect: (Step 1)').fill('It is empty.');
	await button(page, 'Add a step').click();
	await expect(field(page, 'Step 2: What to do')).toBeFocused();
	await field(page, 'Step 2: What to do').fill('A mistake.');
	await button(page, 'Add a step').click();
	await field(page, 'Step 3: What to do').fill('Close it again.');
	await button(page, 'Remove step 2').click();
	await expect(field(page, 'Step 2: What to do')).toHaveValue('Close it again.');
	await expect(field(page, 'Step 2: What to do')).toBeFocused();

	await field(page, 'Someone else').fill('nobody.at.all');
	await field(page, 'Its name (optional)').fill('0.9.18');
	await field(page, 'Where to get it (optional)').fill('hub.example');
	await button(page, 'Send the test').click();
	await expect(main(page)).toContainText('Nobody here is called nobody.at.all.');
	await expect(main(page)).toContainText('Write a whole address that starts with https://');
	await field(page, 'Someone else').fill(asked);
	await field(page, 'Where to get it (optional)').fill('https://hub.example/build');
	await button(page, 'Send the test').click();
	await expect(said(page)).toHaveText('It’s saved.');
	await expect(main(page).getByRole('listitem').filter({ hasText: 'Open the box.' })).toContainText(
		'Expect: It is empty.'
	);
	await expect(link(page, '0.9.18')).toHaveAttribute('href', 'https://hub.example/build');
	await expect(main(page).getByRole('region', { name: 'Who tries it' })).toContainText(asked);
	await isReadable(page, 'a test nobody answered');
});

test('a test that failed is reported, then passes, and its task is done', async ({
	browser,
	page
}) => {
	test.setTimeout(90_000);
	const title = isPhone(page) ? 'Carry the paper lanterns' : 'Follow the silver kites';
	const job = `${title} home`;
	const tester = await another(browser, page, 'tester.tries');
	await signIn(page, nameFor(page, 'manager.asks'));
	await open(page, '/tasks');
	await main(page).getByRole('textbox', { name: 'Write a new task' }).fill(job);
	await page.keyboard.press('Enter');
	await link(page, 'Open it').click();
	await expect(main(page).getByRole('heading', { level: 1, name: job })).toBeVisible();
	const about = new URL(page.url()).pathname;
	const from = (await link(page, 'Write a test').getAttribute('href')) ?? '';
	const address = await addTest(page, title, [nameFor(page, 'tester.tries')], from);
	await expect(link(page, job)).toBeVisible();

	// It is in their bell, and first on their page.
	await open(tester, '/problems');
	await bell(tester).click();
	await expect(tester.getByRole('link', { name: new RegExp(title) })).toContainText(
		'There is something for you to try'
	);
	await tester.keyboard.press('Escape');
	await (await tab(tester)).click();
	const waits = main(tester).getByRole('region', { name: 'For you' });
	await expect(waits).toContainText(title);
	await tester.waitForLoadState('networkidle');
	await isReadable(tester, 'the tests of a tester');
	await waits.getByRole('link', { name: title }).click();
	await expect(main(tester).getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(main(tester)).not.toContainText(job);
	await expect(button(tester, 'Send my answer')).toBeHidden();
	await isReadable(tester, 'a test that waits');
	await answer(tester, 'Failed', 'The door **stays** shut.');
	await expect(said(tester)).toHaveText('Thanks! Your answer is sent.');
	await expect(answers(tester)).toContainText('The door stays shut.');
	await expect(link(tester, 'Report the problem')).toBeFocused();
	await isReadable(tester, 'a test that failed');

	// The form is filled in, and nothing is posted.
	await link(tester, 'Report the problem').click();
	await expect(tester.getByRole('textbox')).toHaveValue(title);
	await main(tester).locator('button.next').click();
	await expect(tester.getByLabel(/How can we see it too\?/)).toHaveValue('1. Open the big door.');
	await expect(main(tester)).toContainText('The door stays shut.');

	await open(page, about);
	await expect(main(page).getByRole('region', { name: 'Tests' })).toContainText('1 failed');
	await bell(page).click();
	await expect(
		page.getByRole('link', { name: new RegExp(`${title}.*answered “Failed”`) })
	).toBeVisible();

	// The last answer counts. The task never moves alone.
	await open(tester, address);
	await link(tester, 'Change my answer').click();
	await answer(tester, 'Passed');
	await expect(main(tester)).toContainText('It’s all good: everyone who was asked passed.');
	await expect(button(tester, 'Move the task to “Done”')).toHaveCount(0);
	await open(page, address);
	await isReadable(page, 'a test that is all good');
	await button(page, 'Move the task to “Done”').click();
	await expect(said(page)).toHaveText('The task is in “Done” now.');
	await expect(button(page, 'Move the task to “Done”')).toHaveCount(0);

	await button(page, 'Close this test').click();
	await expect(said(page)).toHaveText('Nobody is asked any more.');
	await expect(button(page, 'Open it again')).toBeFocused();
	await isReadable(page, 'a test that is closed');
	await open(page, '/tests');
	await main(page)
		.getByRole('link', { name: /closed tests?$/ })
		.click();
	await expect(main(page)).toContainText(title);
	await isReadable(page, 'the closed tests');
	await open(page, address);
	await button(page, 'Remove this test').click();
	await expect(said(page)).toContainText(`“${title}” is removed.`);
	await button(page, 'Undo').click();
	await expect(said(page)).toContainText(`“${title}” is back.`);
});

test('other steps ask again, and nobody writes over someone else', async ({ browser, page }) => {
	test.setTimeout(60_000);
	const title = isPhone(page) ? 'Climb the wooden tower' : 'Cross the frozen bridge';
	const tester = await another(browser, page, 'tester.again');
	const second = await another(browser, page, 'manager.second');
	await signIn(page, nameFor(page, 'manager.first'));
	const address = await addTest(page, title, [nameFor(page, 'tester.again')]);
	await open(tester, address);
	await main(tester).getByText('Passed', { exact: true }).click();

	await open(second, `${address}/edit`);
	await link(page, 'Change this test').click();
	await field(page, 'Step 1: What to do').fill('Open the small door.');
	await button(page, 'Save').click();
	await expect(said(page)).toHaveText('It’s saved.');

	// Whoever had the page open is told, and loses nothing.
	await button(tester, 'Send my answer').click();
	await expect(main(tester).getByRole('alert')).toContainText('This test changed while you');
	await expect(main(tester)).toContainText('Open the small door.');
	await button(tester, 'Send my answer').click();
	await expect(said(tester)).toHaveText('Thanks! Your answer is sent.');

	await field(second, 'Step 1: What to do').fill('Paint the door.');
	await button(second, 'Save').click();
	await expect(main(second).getByRole('alert')).toContainText('Someone else changed it');
	await expect(main(second)).toContainText('Open the small door.');
	await expect(field(second, 'Step 1: What to do')).toHaveValue('Paint the door.');
	await isReadable(second, 'a test someone else changed');
	await button(second, 'Save').click();
	await expect(said(second)).toHaveText('It’s saved.');

	await tester.reload();
	await expect(main(tester)).toContainText('The steps changed since your answer.');
	await expect(answers(tester)).toContainText('About the earlier steps');
	await isReadable(tester, 'a test to try again');
	await open(tester, '/tests');
	await expect(main(tester).getByRole('region', { name: 'For you' })).toContainText(title);
});

test('only who is asked sees a test, and only some write them', async ({ browser, page }) => {
	const title = isPhone(page) ? 'Feed the stone lions' : 'Wake the marble owls';
	const asked = await another(browser, page, 'resident.asked');
	const stranger = await another(browser, page, 'resident.stranger');
	const developer = await another(browser, page, 'developer.looks');
	await signIn(page, nameFor(page, 'manager.chooses'));
	await expect(await tab(asked)).toHaveCount(0);
	await open(page, '/tests/new');
	await field(page, 'Someone else').fill(nameFor(page, 'resident.asked'));
	await field(page, 'What is there to try?').fill(title);
	await field(page, 'Step 1: What to do').fill('Open the big door.');
	await button(page, 'Send the test').click();
	await expect(page).toHaveURL(/saved=yes$/);
	const address = new URL(page.url()).pathname;

	await open(asked, '/problems');
	await expect(await tab(asked)).toBeVisible();
	await open(asked, address);
	await expect(button(asked, 'Close this test')).toHaveCount(0);
	await expect(main(asked).getByRole('radio')).toHaveCount(3);
	expect((await asked.goto('/tests/new'))?.status()).toBe(403);

	expect((await stranger.goto('/tests'))?.status()).toBe(403);
	expect((await stranger.goto(address))?.status()).toBe(404);

	// They see it, and are not asked.
	await open(developer, address);
	await expect(main(developer).getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(main(developer).getByRole('radio')).toHaveCount(0);
	await expect(link(developer, 'Change this test')).toHaveCount(0);
	expect((await developer.goto(`${address}/edit`))?.status()).toBe(403);
	const closing = await developer.request.post(`${address}?/close`, {
		headers: { origin: new URL(page.url()).origin },
		form: {}
	});
	expect(await closing.text()).toContain('403');
});

test('a test is written and answered without JavaScript', async ({ browser, page }) => {
	const title = isPhone(page) ? 'Fold the linen maps' : 'Sort the amber beads';
	const tester = await another(browser, page, 'tester.plain', false);
	const manager = await another(browser, page, 'manager.plain', false);
	await manager.goto('/tests/new');
	await field(manager, 'What is there to try?').fill(title);
	await field(manager, 'Step 1: What to do').fill('Open the big door.');
	await button(manager, 'Add a step').click();
	await expect(field(manager, 'What is there to try?')).toHaveValue(title);
	await field(manager, 'Step 2: What to do').fill('Close it.');
	await button(manager, 'Send the test').click();
	await expect(main(manager)).toContainText('Choose who tries it.');
	await main(manager)
		.getByRole('checkbox', { name: nameFor(page, 'tester.plain') })
		.check();
	await button(manager, 'Send the test').click();
	await expect(said(manager)).toHaveText('It’s saved.');
	const address = new URL(manager.url()).pathname;

	await tester.goto(address);
	await main(tester).getByText('Couldn’t test', { exact: true }).click();
	await field(tester, 'Say more (optional)').fill('The door is *gone*.');
	await button(tester, 'Send my answer').click();
	await expect(main(tester)).toContainText('Thanks! Your answer is sent.');
	await expect(answers(tester)).toContainText('The door is gone.');
	await manager.goto(address);
	await expect(answers(manager)).toContainText('Couldn’t test');
	await button(manager, 'Close this test').click();
	await expect(main(manager)).toContainText('Nobody is asked any more.');
});
