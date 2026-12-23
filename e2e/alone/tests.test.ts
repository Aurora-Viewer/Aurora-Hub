import { expect, test, type Page } from '@playwright/test';
import { connectGitHub, isReadable, open, signIn } from '../open.ts';

// A test that starts from a merged pull request. There is one connection to GitHub for the whole hub.
// The made-up GitHub has two that are merged: 41 says how to test it, 42 says that nobody has to.

const main = (page: Page) => page.getByRole('main');
const field = (page: Page, name: string) => main(page).getByRole('textbox', { name, exact: true });
const TITLE = 'Keep the names of the mini-map apart';

test('a test starts from a merged pull request', async ({ browser, page }) => {
	test.setTimeout(60_000);
	const manager = await (await browser.newContext()).newPage();
	await signIn(manager, 'manager.pulls');
	const pull = field(manager, 'Start from a merged pull request');
	await open(manager, '/tests/new');
	await expect(pull).toHaveCount(0);

	await signIn(page, 'founder.tests');
	await connectGitHub(page, true);
	await open(manager, '/tests/new');
	const read = async (what: string) => {
		await pull.fill(what);
		await main(manager).getByRole('button', { name: 'Fill in' }).click();
	};
	await read('999');
	await expect(main(manager)).toContainText('This project has no pull request with this number.');
	await isReadable(manager, 'a pull request that is not there');
	await read('#42');
	await expect(main(manager)).toContainText('It doesn’t say how to test it');
	await expect(field(manager, 'What is there to try?')).toHaveValue(
		'Build the viewer with fewer steps'
	);
	await expect(field(manager, 'Step 1: What to do')).toHaveValue('');

	// What was written already stays.
	await field(manager, 'Its name (optional)').fill('main of today');
	await read('https://github.com/Aurora-Viewer/Made-Up/pull/41');
	await expect(main(manager)).toContainText('Its title and 3 steps are filled in.');
	await expect(field(manager, 'What is there to try?')).toHaveValue(TITLE);
	await expect(field(manager, 'Step 2: What to do')).toHaveValue(
		'Zoom in with the wheel, then out again.'
	);
	await expect(field(manager, 'Expect: (Step 2)')).toHaveValue(
		'the names move apart, and none of them jumps.'
	);
	await expect(field(manager, 'Its name (optional)')).toHaveValue('main of today');
	await isReadable(manager, 'a test from a pull request');
	await main(manager).getByRole('checkbox', { name: 'The QA team' }).check();
	await main(manager).getByRole('button', { name: 'Send the test' }).click();
	await expect(main(manager).getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
	await expect(main(manager).getByRole('link', { name: '#41' })).toHaveAttribute(
		'href',
		/\/pull\/41$/
	);

	// Leaves the hub as it was for the other tests.
	await manager.waitForLoadState('networkidle');
	await main(manager).getByRole('button', { name: 'Remove this test' }).click();
	await expect(main(manager)).toContainText('is removed.');
	await connectGitHub(page, false);
});
