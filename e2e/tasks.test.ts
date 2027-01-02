import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	another,
	isPhone,
	isReadable,
	lookForNews,
	nameFor,
	open,
	signIn,
	team,
	write
} from './open.ts';

// The tasks of the team and their epics. Each test writes its own, and finds them by their words.

const main = (page: Page) => page.getByRole('main');
const card = (page: Page, title: string) => main(page).getByRole('article', { name: title });
const column = (page: Page, name: string) =>
	main(page).getByRole('region', { name: new RegExp(`^${name}`) });
const said = (page: Page) => main(page).getByRole('status');
/** What was done on the page of a task, beside its text. */
const did = (page: Page) => main(page).locator('.side').getByRole('status');
const undo = (page: Page) => main(page).getByRole('button', { name: 'Undo' });
const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ });
const menu = (page: Page, name: string) => main(page).getByRole('combobox', { name });
const related = (page: Page) => main(page).getByRole('region', { name: 'Related tasks' });
const relate = (page: Page) => related(page).getByRole('searchbox', { name: 'Relate a task' });
/** What a name is in the menu, whatever they hold. */
const choose = async (list: Locator, name: string) =>
	list.selectOption(await list.locator('option').filter({ hasText: name }).getAttribute('value'));

/** Writes a task and opens it. Gives its address. */
async function addTask(page: Page, title: string) {
	await open(page, '/tasks');
	await main(page).getByRole('textbox', { name: 'Write a new task' }).fill(title);
	await page.keyboard.press('Enter');
	await expect(said(page)).toContainText(`“${title}” is in the backlog.`);
	await main(page).getByRole('link', { name: 'Open it' }).click();
	await expect(main(page).getByRole('heading', { level: 1, name: title })).toBeVisible();
	await page.waitForLoadState('networkidle');
	return new URL(page.url()).pathname;
}

/** Moves it from its card, and gives what opens the menu. */
async function move(page: Page, title: string, to: string) {
	const face = main(page).getByLabel(`Move “${title}”`);
	await face.click();
	await card(page, title).getByRole('button', { name: to }).click();
	return face;
}

test('a very long word stays in the message about its task', async ({ page }) => {
	await signIn(page, nameFor(page, 'developer.lengthy'));
	await open(page, '/tasks');
	const title = `shadow_${'cascade_'.repeat(isPhone(page) ? 12 : 13)}split`;
	await main(page).getByRole('textbox', { name: 'Write a new task' }).fill(title);
	await page.keyboard.press('Enter');
	await expect(said(page)).toContainText(`“${title}” is in the backlog.`);
	await isReadable(page, 'the board with a very long word');
});

test('a developer writes a task, finds it and moves it', async ({ page }) => {
	const title = isPhone(page) ? 'Polish the brass teapots' : 'Count the velvet umbrellas';
	await signIn(page, nameFor(page, 'developer.board'));
	await open(page, '/tasks');
	const field = main(page).getByRole('textbox', { name: 'Write a new task' });
	await field.fill(`  ${title} `);
	await page.keyboard.press('Enter');
	await expect(said(page)).toContainText(`“${title}” is in the backlog.`);
	// Ready for the next one.
	await expect(field).toHaveValue('');
	await expect(field).toBeFocused();
	await isReadable(page, 'the board of tasks');

	await main(page).getByRole('searchbox', { name: 'Search the tasks' }).fill(title);
	await expect(page).toHaveURL(/\?q=/);
	await expect(main(page).getByRole('article')).toHaveCount(1);
	await expect(column(page, 'Backlog')).toContainText(title);
	const face = await move(page, title, 'To do');
	await expect(said(page)).toContainText(`“${title}” is now in “To do”.`);
	await expect(column(page, 'To do')).toContainText(title);
	await expect(face).toBeFocused();
	await undo(page).click();
	await expect(column(page, 'Backlog')).toContainText(title);

	// Escape closes the menu, and the focus is not lost.
	await face.click();
	await page.keyboard.press('Escape');
	await expect(card(page, title).getByRole('button')).toHaveCount(0);
	await expect(face).toBeFocused();
	// Even before the browser says that the menu is open.
	await face.evaluate((summary: HTMLElement) => {
		summary.click();
		summary.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	});
	await expect(card(page, title).getByRole('button')).toHaveCount(0);

	await main(page).getByRole('link', { name: 'List' }).click();
	await expect(page).toHaveURL(/view=list/);
	await expect(column(page, 'Backlog')).toContainText(title);
	await isReadable(page, 'the list of tasks');
	await menu(page, 'Show').selectOption('Mine');
	await expect(main(page)).toContainText('No task found');
	await isReadable(page, 'no task found');
	await page.reload();
	await expect(menu(page, 'Show')).toHaveValue('me');
});

test('a task can be dragged to another column', async ({ page }) => {
	test.skip(isPhone(page), 'a phone has the menu');
	const title = 'Whisper to the paper lanterns';
	await signIn(page, nameFor(page, 'developer.drag'));
	await addTask(page, title);
	await open(page, `/tasks?q=${encodeURIComponent(title)}`);
	await card(page, title).dragTo(column(page, 'Grid check'));
	await expect(said(page)).toContainText(`“${title}” is now in “Grid check”.`);
	await expect(column(page, 'Grid check')).toContainText(title);
});

test('everything about a task is changed on its page', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Iron the winter curtains' : 'Teach the parrots to wait';
	const better = `${title} slowly`;
	const text = 'Try it on a full region, then on an empty one.';
	await signIn(page, nameFor(page, 'developer.page'));
	const address = await addTask(page, title);
	await expect(main(page)).toContainText('No details yet.');
	await isReadable(page, 'a new task');

	await main(page).getByRole('link', { name: 'Change the title or the text' }).click();
	const name = main(page).getByRole('textbox', { name: 'Title' });
	await expect(name).toBeFocused();
	await name.fill('');
	await main(page).getByRole('button', { name: 'Save' }).click();
	await expect(main(page).getByRole('alert')).toHaveText('It needs a title.');
	await name.fill(better);
	await write(main(page).getByRole('textbox', { name: 'Details' }), text);
	await isReadable(page, 'changing a task');
	await main(page).getByRole('button', { name: 'Save' }).click();
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(better);
	await expect(main(page)).toContainText(text);
	await expect(page).toHaveURL(address);

	await menu(page, 'Column').selectOption('Grid check');
	await expect(did(page)).toContainText('It’s now in “Grid check”.');
	await undo(page).click();
	await expect(menu(page, 'Column')).toHaveValue('backlog');
	await menu(page, 'Column').selectOption('To do');
	await expect(main(page).getByRole('region', { name: 'History' })).toContainText(
		'moved it to “To do”'
	);
	// How much it matters is for the project manager to say.
	await expect(menu(page, 'Priority')).toHaveCount(0);
	const manager = await another(browser, page, 'manager.page');
	await open(manager, address);
	await menu(manager, 'Priority').selectOption('High');
	await expect(did(manager)).toContainText('Saved.');

	// The problem it is for, by its address.
	await main(page).getByRole('link', { name: 'Link a problem or an idea' }).click();
	const which = main(page).getByRole('textbox', { name: 'Which problem or idea is it for?' });
	await expect(which).toBeFocused();
	await which.fill('999999');
	await main(page).getByRole('button', { name: 'Link it' }).click();
	await expect(main(page).getByRole('alert')).toContainText('There is no problem or idea');
	await isReadable(page, 'linking a task');
	const post = isPhone(page) ? '/ideas' : '/problems';
	await open(manager, post);
	const link = manager.getByRole('main').getByRole('article').getByRole('link').first();
	const about = (await link.innerText()).trim();
	const there = (await link.getAttribute('href')) ?? '';
	await which.fill(new URL(there, page.url()).href);
	await main(page).getByRole('button', { name: 'Link it' }).click();
	await expect(main(page).getByRole('link', { name: about })).toBeVisible();
	await open(page, there);
	await team(page).getByRole('link', { name: better }).click();
	await expect(page).toHaveURL(address);

	await write(main(page).getByRole('textbox', { name: 'Add a comment' }), 'It holds.');
	await main(page).getByRole('button', { name: 'Comment', exact: true }).click();
	await expect(main(page).getByRole('region', { name: 'Comments' })).toContainText('It holds.');
	await isReadable(page, 'a full task');

	await main(page).getByRole('button', { name: 'Remove this task' }).click();
	await expect(page).toHaveURL(/\/tasks\?removed=/);
	await expect(said(page)).toContainText(`“${better}” is removed.`);
	expect((await page.request.get(address)).status()).toBe(404);
	await undo(page).click();
	await expect(said(page)).toContainText(`“${better}” is back.`);
	await open(page, address);
	await expect(main(page)).toContainText('It holds.');
});

test('two people at once lose nothing', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Water the glass flowers' : 'Wind the seven clocks';
	await signIn(page, nameFor(page, 'developer.first'));
	const address = await addTask(page, title);
	await main(page).getByRole('link', { name: 'Change the title or the text' }).click();
	await write(main(page).getByRole('textbox', { name: 'Details' }), 'In the morning.');
	const other = await another(browser, page, 'developer.second');
	await open(other, `${address}?ask=edit`);
	await write(main(other).getByRole('textbox', { name: 'Details' }), 'In the evening.');
	await main(other).getByRole('button', { name: 'Save' }).click();
	await expect(main(other)).toContainText('In the evening.');
	await main(page).getByRole('button', { name: 'Save' }).click();
	await expect(main(page).getByRole('alert')).toContainText('Someone else changed it');
	await expect(main(page).getByRole('textbox', { name: 'Details' })).toHaveText('In the morning.');
	await expect(main(page)).toContainText('In the evening.');
	await isReadable(page, 'a task that someone else changed');
	await main(page).getByRole('button', { name: 'Save' }).click();
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(main(page)).toContainText('In the morning.');

	await open(other, address);
	await menu(page, 'Column').selectOption('To do');
	await expect(did(page)).toContainText('It’s now in “To do”.');
	await menu(other, 'Column').selectOption('Done');
	await expect(main(other).getByRole('alert')).toContainText('Someone else just changed this.');
	await expect(menu(other, 'Column')).toHaveValue('todo');
});

test('a project manager gives a task, and the developer hears of it', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Fold the paper boats' : 'Tune the garden harps';
	const name = nameFor(page, 'developer.hears');
	const developer = await another(browser, page, 'developer.hears');
	await signIn(page, nameFor(page, 'manager.gives'));
	const address = await addTask(page, title);
	await choose(menu(page, 'Who does it'), name);
	await expect(did(page)).toContainText(`Assigned to ${name}.`);
	await main(page).getByRole('link', { name: 'Highlight' }).click();
	await main(page)
		.getByRole('textbox', { name: /Why does it matter/ })
		.fill('It rains soon.');
	await main(page).getByRole('button', { name: 'Highlight' }).click();
	await expect(main(page)).toContainText('Super important It rains soon.');
	await isReadable(page, 'a highlighted task');

	await open(developer, '/work');
	const mine = main(developer).getByRole('region', { name: 'What you work on' });
	await expect(mine).toContainText('It rains soon.');
	await isReadable(developer, 'my work with a task');
	await bell(developer).click();
	const news = developer.getByRole('link', { name: title }).filter({ hasText: 'Assigned to you' });
	await expect(news).toContainText('Highlighted: It rains soon.');
	await news.click();
	await expect(developer).toHaveURL(address);
	await expect(bell(developer)).toHaveAccessibleName('Notifications');

	await main(developer).getByRole('button', { name: 'Let go' }).click();
	await expect(menu(developer, 'Who does it')).toHaveCount(0);
	await expect(main(developer)).toContainText('let it go');
	await write(main(developer).getByRole('textbox', { name: 'Add a comment' }), 'I am away.');
	await main(developer).getByRole('button', { name: 'Comment', exact: true }).click();
	await expect(main(developer)).toContainText('I am away.');
	// Whoever wrote it hears what is said about it.
	await open(page, '/problems');
	await bell(page).click();
	await expect(page.getByRole('link', { name: title })).toContainText(`${name} commented`);
});

test('a name in a comment tells them', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Water the glass roses' : 'Tie the silver kites';
	const name = nameFor(page, 'developer.named');
	const developer = await another(browser, page, 'developer.named');
	await signIn(page, nameFor(page, 'manager.names'));
	const address = await addTask(page, title);
	const field = main(page).getByRole('textbox', { name: 'Add a comment' });
	await expect(field).toHaveAccessibleDescription(/Write @ and a username/);
	await write(field, `@${name}, can you look? Or @nobody.`);
	await main(page).getByRole('button', { name: 'Comment', exact: true }).click();
	await expect(main(page).locator('strong', { hasText: '@' })).toHaveText(`@${name}`);
	await isReadable(page, 'a task with a name in a comment');

	await open(developer, '/problems');
	await bell(developer).click();
	const news = developer.getByRole('link', { name: title });
	await expect(news).toContainText('named you in a comment');
	await news.click();
	await expect(developer).toHaveURL(address);
	await expect(main(developer)).toContainText('can you look?');
	await expect(bell(developer)).toHaveAccessibleName('Notifications');
});

test('tasks are related, found or written on the spot', async ({ page }) => {
	const [first, second, check] = isPhone(page)
		? ['Mend the copper kettle', 'Polish the copper spoons', 'Listen to the copper bell']
		: ['Mend the amber window', 'Polish the amber beads', 'Look through the amber glass'];
	await signIn(page, nameFor(page, 'developer.relates'));
	const other = await addTask(page, second);
	const address = await addTask(page, first);
	await expect(related(page)).not.toContainText('left of');

	await relate(page).fill(second.slice(0, -2));
	await isReadable(page, 'looking for a related task');
	await related(page)
		.getByRole('button', { name: `Relate “${second}”` })
		.click();
	await expect(related(page)).toContainText('1 left of 1');
	await expect(related(page).getByRole('link', { name: second })).toBeVisible();
	await expect(relate(page)).toBeFocused();

	// What nobody wrote yet is added on the spot, and the field is ready for the next one.
	await relate(page).fill(check);
	await related(page).getByRole('button', { name: 'Add to “Grid check”' }).click();
	await expect(related(page)).toContainText('2 left of 2');
	await expect(related(page).getByRole('listitem').filter({ hasText: check })).toContainText(
		'Grid check'
	);
	await expect(relate(page)).toHaveValue('');
	await expect(relate(page)).toBeFocused();
	await expect(page).toHaveURL(address);
	await isReadable(page, 'a task with related ones');

	// It shows on the other side too, and what is over is folded.
	await related(page).getByRole('link', { name: check }).click();
	await expect(main(page).getByRole('heading', { level: 1, name: check })).toBeVisible();
	await expect(related(page).getByRole('link', { name: first })).toBeVisible();
	await menu(page, 'Column').selectOption('Done');
	await expect(did(page)).toContainText('It’s now in “Done”.');
	await related(page).getByRole('link', { name: first }).click();
	await expect(related(page)).toContainText('1 left of 2');
	await expect(related(page).getByRole('link', { name: check })).toBeHidden();
	await related(page).getByText('1 done or cancelled').click();
	await expect(related(page).getByRole('link', { name: check })).toBeVisible();
	await isReadable(page, 'a task with related ones that are over');

	await related(page)
		.getByRole('button', { name: `Unlink “${second}”` })
		.click();
	await expect(related(page)).toContainText('0 left of 1');
	await open(page, other);
	await expect(related(page).getByRole('link')).toHaveCount(0);

	// A number is not the title of a new one.
	await relate(page).fill('999999');
	await expect(related(page)).toContainText('No task found');
	await expect(related(page).getByRole('button')).toHaveCount(0);
	await relate(page).fill(`#${address.split('/').at(-1) ?? ''}`);
	await expect(related(page).getByRole('button', { name: `Relate “${first}”` })).toBeVisible();
});

/** Writes tasks related to this one, without its page. */
async function addRelated(page: Page, address: string, titles: string[]) {
	const headers = { origin: new URL(page.url()).origin };
	for (const title of titles) {
		const form = { title, column: 'backlog' };
		const sent = await page.request.post(`${address}?/addRelated`, { form, headers });
		expect(sent.status()).toBe(200);
	}
	await open(page, address);
}

test('the crosses of related tasks can be pressed one after the other', async ({ page }) => {
	const words = isPhone(page) ? 'paper fan' : 'paper crane';
	await signIn(page, nameFor(page, 'developer.crosses'));
	const address = await addTask(page, `Fold a ${words}`);
	const [over, third, second, first] = ['over', 'third', 'second', 'first'].map(
		(which) => `The ${which} ${words}`
	) as [string, string, string, string];
	await addRelated(page, address, [over, third, second, first]);
	const there = await related(page).getByRole('link', { name: over }).getAttribute('href');
	const headers = { origin: new URL(page.url()).origin };
	await page.request.post(`${there ?? ''}?/move`, {
		form: { from: 'backlog', to: 'done' },
		headers
	});
	await open(page, address);
	await expect(related(page)).toContainText('3 left of 4');
	const cross = (title: string) => related(page).getByRole('button', { name: `Unlink “${title}”` });
	await cross(first).focus();
	// The next one comes in its place, every time.
	await page.keyboard.press('Enter');
	await expect(cross(second)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(cross(third)).toBeFocused();
	// The one that is over is folded: the field is next.
	await page.keyboard.press('Enter');
	await expect(related(page)).toContainText('0 left of 1');
	await expect(relate(page)).toBeFocused();
});

test('nothing that is typed is lost beside the related tasks', async ({ page }) => {
	const words = isPhone(page) ? 'copper whistle' : 'silver whistle';
	await signIn(page, nameFor(page, 'developer.keeps'));
	const other = await addTask(page, `Hang the ${words}`);
	const address = await addTask(page, `Blow the ${words}`);
	await addRelated(page, address, [`Clean the ${words}`]);

	// The question beside it and the search do not take each other's words.
	await relate(page).fill(words);
	await expect(page).toHaveURL(/find=/);
	await main(page).getByRole('link', { name: 'Link a problem or an idea' }).click();
	const which = main(page).getByRole('textbox', { name: 'Which problem or idea is it for?' });
	await which.fill('999999');
	await expect(relate(page)).toHaveValue(words);
	await relate(page).fill(`Hang the ${words}`);
	await expect(related(page).getByRole('button', { name: /^Relate/ })).toHaveCount(1);
	await expect(which).toHaveValue('999999');
	await main(page).getByRole('link', { name: 'Cancel' }).click();
	await expect(which).toHaveCount(0);
	await expect(relate(page)).toHaveValue(`Hang the ${words}`);

	// Someone removed it meanwhile.
	const headers = { origin: new URL(page.url()).origin };
	await page.request.post(`${other}?/remove`, { form: {}, headers, maxRedirects: 0 });
	await related(page)
		.getByRole('button', { name: /^Relate/ })
		.click();
	await expect(related(page).getByRole('alert')).toHaveText(
		'Someone else just changed this. Here is how it is now.'
	);
	await expect(related(page).getByRole('button', { name: /^Relate/ })).toHaveCount(0);

	// The hub does not answer for a moment.
	const comment = main(page).getByRole('textbox', { name: 'Add a comment' });
	await write(comment, 'A long thought.');
	await page.route(/\/tasks\/\d+/, (route) => route.abort());
	await related(page)
		.getByRole('button', { name: /^Unlink/ })
		.click();
	await expect(related(page).getByRole('alert')).toContainText('That didn’t work');
	await expect(comment).toHaveText('A long thought.');
	await page.unroute(/\/tasks\/\d+/);
});

test('the field says what is related already, and takes a title with an address', async ({
	page
}) => {
	const words = isPhone(page) ? 'quiet bell' : 'quiet drum';
	await signIn(page, nameFor(page, 'developer.says'));
	const address = await addTask(page, `Hear the ${words}`);
	await addRelated(page, address, [`Paint the ${words}`]);
	const link = related(page).getByRole('link', { name: `Paint the ${words}` });
	const there = (await link.getAttribute('href')) ?? '';
	await relate(page).fill(`#${there.split('/').at(-1) ?? ''}`);
	await expect(related(page)).toContainText('It’s related already.');
	await expect(related(page)).not.toContainText('No task found');
	await relate(page).fill(`Compare with https://hub.example${address} by night`);
	await expect(related(page).getByRole('button', { name: 'Add to “Backlog”' })).toBeVisible();

	// Going to another task is not undone by a search that was still to come.
	await relate(page).fill('half a wo');
	await link.click();
	await expect(page).toHaveURL(there);
	await page.waitForTimeout(600);
	await expect(page).toHaveURL(there);
	await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(`Paint the ${words}`);
});

test('what is typed to relate a task stays when news comes', async ({ page }) => {
	await signIn(page, nameFor(page, 'developer.slow'));
	await addTask(page, isPhone(page) ? 'Air the moon curtains' : 'Dust the moon shelves');
	await relate(page).pressSequentially('half a wo');
	await lookForNews(page);
	await lookForNews(page);
	await expect(relate(page)).toHaveValue('half a wo');
	await expect(relate(page)).toBeFocused();
});

test('tasks work without JavaScript too', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Sort the lost buttons' : 'Weigh the evening fog';
	const plain = await another(browser, page, 'developer.plain', false);
	await plain.goto('/tasks');
	await main(plain).getByRole('textbox', { name: 'Write a new task' }).fill(title);
	await main(plain).getByRole('button', { name: 'Add' }).click();
	await expect(said(plain)).toContainText(`“${title}” is in the backlog.`);
	await plain.goto(`/tasks?q=${encodeURIComponent(title)}`);
	await move(plain, title, 'In progress');
	await expect(column(plain, 'In progress')).toContainText(title);
	await undo(plain).click();
	await expect(column(plain, 'Backlog')).toContainText(title);

	await plain.goto(`/tasks?q=${encodeURIComponent(title)}`);
	await card(plain, title).getByRole('link', { name: title }).click();
	await menu(plain, 'Column').selectOption('To do');
	await main(plain).getByRole('button', { name: 'Save' }).first().click();
	await expect(menu(plain, 'Column')).toHaveValue('todo');
	await main(plain).getByRole('link', { name: 'Change the title or the text' }).click();
	await main(plain).getByRole('textbox', { name: 'Title' }).fill(`${title} twice`);
	await main(plain).getByRole('button', { name: 'Save' }).first().click();
	await expect(main(plain).getByRole('heading', { level: 1 })).toHaveText(`${title} twice`);
	await relate(plain).fill(`${title} once`);
	await relate(plain).press('Enter');
	await related(plain).getByRole('button', { name: 'Add to “Backlog”' }).click();
	await expect(related(plain)).toContainText('1 left of 1');
	await related(plain)
		.getByRole('button', { name: `Unlink “${title} once”` })
		.click();
	await expect(related(plain).getByRole('link')).toHaveCount(0);
	await relate(plain).fill(`${title} once`);
	await relate(plain).press('Enter');
	await related(plain)
		.getByRole('button', { name: `Relate “${title} once”` })
		.click();
	await expect(related(plain)).toContainText('1 left of 1');

	await main(plain).getByRole('button', { name: 'Remove this task' }).click();
	await expect(said(plain)).toContainText('is removed.');
	await undo(plain).click();
	await expect(said(plain)).toContainText('is back.');
});

test('an epic groups tasks, problems and ideas', async ({ page, browser }) => {
	const [epic, one, two] = isPhone(page)
		? ['A softer orchestra', 'Wax the cello strings', 'Rest the tired drums']
		: ['A quieter carnival', 'Oil the wooden horses', 'Dim the mirror maze'];
	await signIn(page, nameFor(page, 'manager.epic'));
	await addTask(page, one);
	const task = await addTask(page, two);
	await main(page).getByRole('link', { name: 'Tasks', exact: true }).click();
	await main(page).getByRole('link', { name: 'Epics', exact: true }).click();
	await expect(page).toHaveURL('/tasks/epics');
	await isReadable(page, 'the epics');
	await main(page).getByRole('textbox', { name: 'Start a new epic' }).fill(epic);
	await page.keyboard.press('Enter');
	await expect(main(page).getByRole('heading', { level: 1, name: epic })).toBeVisible();
	const address = new URL(page.url()).pathname;
	await isReadable(page, 'an empty epic');

	const find = main(page).getByRole('searchbox', { name: 'Add something to it' });
	await find.fill(one);
	await main(page)
		.getByRole('button', { name: `Add “${one}”` })
		.click();
	await expect(main(page)).toContainText(`“${one}” is in the epic.`);
	await expect(main(page)).toContainText('0 of 1 done');
	await isReadable(page, 'an epic with one thing');
	await main(page)
		.getByRole('button', { name: `Take “${one}” out of the epic` })
		.click();
	await expect(main(page)).toContainText(`“${one}” isn’t in the epic any more.`);
	await undo(page).click();
	await expect(main(page)).toContainText('0 of 1 done');

	await main(page).getByRole('link', { name: 'Change this epic' }).click();
	await main(page).getByRole('textbox', { name: 'Goal' }).fill('Neighbours sleep well.');
	await main(page).getByRole('textbox', { name: 'Target release' }).fill('1.2');
	await isReadable(page, 'changing an epic');
	await main(page).getByRole('button', { name: 'Save' }).click();
	await expect(main(page)).toContainText('Neighbours sleep well.');

	// From the page of a task too, and it counts what is done.
	await open(page, task);
	await menu(page, 'Epic').selectOption(epic);
	await expect(did(page)).toContainText('Saved.');
	await menu(page, 'Column').selectOption('Done');
	await expect(did(page)).toContainText('It’s now in “Done”.');

	// Developers read it.
	const developer = await another(browser, page, 'developer.epic');
	await open(developer, '/tasks/epics');
	await expect(main(developer).getByRole('textbox')).toHaveCount(0);
	await main(developer).getByRole('link', { name: epic }).click();
	await expect(main(developer)).toContainText('1 of 2 done');
	await expect(main(developer).getByRole('button')).toHaveCount(0);
	await open(developer, task);
	await expect(menu(developer, 'Epic')).toHaveCount(0);
	await expect(main(developer).getByRole('link', { name: epic })).toBeVisible();

	// What is open leaves it, and stays open.
	await open(page, address);
	await main(page).getByRole('link', { name: 'Close the epic' }).click();
	await expect(main(page)).toContainText('Close it with 1 thing still open?');
	await isReadable(page, 'closing an epic');
	await main(page).getByRole('button', { name: 'Yes, close it' }).click();
	await expect(main(page)).toContainText('The epic is closed.');
	await expect(main(page)).not.toContainText(one);
	await open(page, '/tasks/epics');
	await expect(main(page)).not.toContainText(epic);
	await main(page)
		.getByRole('link', { name: /^Closed epics/ })
		.click();
	await main(page).getByRole('link', { name: epic }).click();
	await main(page).getByRole('button', { name: 'Open it again' }).click();
	await expect(main(page)).toContainText('The epic is open again.');
});

test('nobody else gets anything of them', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Hide the blue ladder' : 'Hide the green ladder';
	const developer = await another(browser, page, 'developer.hides');
	const task = await addTask(developer, title);
	await open(developer, '/problems');
	const link = main(developer)
		.getByRole('article')
		.getByRole('link')
		.nth(isPhone(page) ? 1 : 3);
	const post = (await link.getAttribute('href')) ?? '';
	const headers = { origin: new URL(developer.url()).origin };
	const linked = await developer.request.post(`${task}?/link`, {
		form: { from: '', text: new URL(post, developer.url()).href },
		headers
	});
	expect(linked.status()).toBe(200);
	await open(developer, post);
	await expect(main(developer)).toContainText(title);

	await open(page, '/tasks');
	await expect(page).toHaveURL('/sign-in?to=%2Ftasks');
	await signIn(page, nameFor(page, 'florist.hides'));
	for (const name of ['qa.hides', 'moderator.hides'])
		expect((await (await another(browser, page, name)).goto('/tasks'))?.status()).toBe(403);
	for (const address of ['/tasks', task, '/tasks/epics', '/tasks/epics/1'])
		expect((await page.request.get(address)).status(), address).toBe(403);
	for (const [where, form] of [
		['/tasks?/add', { title: 'Mine!' }],
		[`${task}?/move`, { from: 'backlog', to: 'done' }],
		[`${task}?/comment`, { text: 'Hello?' }],
		[`${task}?/relate`, { task: '1', wanted: 'yes' }],
		[`${task}?/addRelated`, { title: 'Mine!', column: 'backlog' }],
		['/tasks/epics?/add', { title: 'Mine!' }]
	] as const)
		expect((await page.request.post(where, { form, headers })).status(), where).toBe(403);
	const sent = await (await page.request.get(`${post}/__data.json`)).text();
	expect(sent).not.toContain(title);

	// Epics are for the project manager, and how much a task matters too.
	for (const [where, form] of [
		['/tasks/epics?/add', { title: 'Mine!' }],
		['/tasks/epics/1?/close', { open: '0' }],
		[`${task}?/priority`, { from: '', to: 'high' }],
		[`${task}?/epic`, { from: '', to: '1' }]
	] as const)
		expect((await developer.request.post(where, { form, headers })).status(), where).toBe(403);
});
