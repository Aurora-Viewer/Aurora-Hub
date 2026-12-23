import { expect, test, type Page } from '@playwright/test';
import {
	another,
	askCode,
	CODE,
	isDrawn,
	isPhone,
	isReadable,
	nameFor,
	open,
	picture,
	signIn,
	typeCode,
	write
} from './open.ts';

// Private requests: someone writes to the team, the team answers. Each screen has its own people and
// its own requests: the two run at the same time on one hub, with one inbox.

const main = (page: Page) => page.getByRole('main');
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const box = (page: Page, name: string) => main(page).getByRole('textbox', { name, exact: true });
const said = (page: Page, text: string) =>
	expect(main(page).getByRole('status').filter({ hasText: text })).toBeVisible();

const added = (page: Page) =>
	main(page).getByRole('list', { name: 'Your pictures' }).getByRole('listitem');

/** Writes to the team, and gives the address of the request. */
async function ask(page: Page, subject: string, text: string) {
	await open(page, `/contact?topic=question&subject=${encodeURIComponent(subject)}`);
	await write(box(page, 'Your message'), text);
	await button(page, 'Send to the team').click();
	await expect(page).toHaveURL(/\/requests\/\d+$/);
	await page.waitForLoadState('networkidle');
	return page.url();
}

/** Opens a request from the inbox, found by its subject. */
async function find(page: Page, subject: string) {
	await open(page, '/inbox');
	await page.getByRole('searchbox', { name: 'Find a request' }).fill(subject);
	await main(page).getByRole('link', { name: subject }).click();
	await expect(main(page).getByRole('heading', { level: 2, name: subject })).toBeVisible();
	await page.waitForLoadState('networkidle');
}

test('someone writes to the team, on the way of posting', async ({ page }) => {
	const subject = isPhone(page) ? 'May I use your logo?' : 'May I translate the site?';
	const contact = page.getByRole('contentinfo').getByRole('link', { name: 'Contact the team' });
	await open(page, '/problems');
	await contact.click();
	// They sign in on the way.
	await askCode(page, nameFor(page, 'curious'));
	await typeCode(page, CODE);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contact the team');

	// The words of a post that is none come along. Never two ways to the same place on one page.
	await open(page, '/post');
	await expect(contact).toHaveCount(0);
	await box(page, 'Describe it in a few words').fill(subject);
	await main(page).getByRole('link', { name: 'Something else? Write to the team' }).click();
	await expect(box(page, 'Subject')).toHaveValue(subject);
	await expect(contact).toHaveCount(0);
	await page.waitForLoadState('networkidle');

	await button(page, 'Send to the team').click();
	await expect(main(page).getByRole('alert')).toHaveText('Choose what it is about first.');
	await isReadable(page, 'a request without a topic');
	await main(page).getByText('Partnership or press').click();
	await button(page, 'Send to the team').click();
	await expect(main(page).getByRole('alert')).toHaveText('Write your message first.');
	await expect(box(page, 'Your message')).toBeFocused();

	await write(box(page, 'Your message'), 'For a page about viewers.');
	await main(page)
		.locator('input[type="file"]')
		.setInputFiles(await picture(page, 'page.png', '#446688'));
	await expect(added(page)).toHaveCount(1);
	await button(page, 'Send to the team').click();
	await expect(main(page).getByRole('heading', { level: 2, name: subject })).toBeVisible();
	await said(page, 'Sent. We’ll tell you when the team answers.');
	await isDrawn(main(page).locator('li img').last());
	await isReadable(page, 'my request');

	// It is over, a mistake, and over again.
	await button(page, 'This is solved').click();
	await expect(main(page)).toContainText('Closed. Thanks for letting us know.');
	await expect(box(page, 'Your reply')).toHaveCount(0);
	await button(page, 'Undo').click();
	await said(page, 'Reopened. Tell the team what is still wrong.');
	await button(page, 'This is solved').click();
	await open(page, page.url());
	await expect(main(page)).toContainText('You can reopen it until');
	await isReadable(page, 'a closed request');
	await button(page, 'Reopen').click();
	await write(box(page, 'Your reply'), 'One more thing.');
	await button(page, 'Send').click();
	await expect(main(page).getByRole('listitem').last()).toContainText('One more thing.');

	await open(page, '/requests');
	await expect(main(page).getByRole('link', { name: subject })).toContainText('One more thing.');
	await isReadable(page, 'my requests');
});

test('the team answers, and the resident hears it', async ({ page, browser }) => {
	const subject = isPhone(page) ? 'Is there a phone version?' : 'Is there a Linux version?';
	const secret = isPhone(page) ? 'Ask the baker first' : 'Ask the gardener first';
	await signIn(page, nameFor(page, 'asker'));
	const address = await ask(page, subject, 'I looked, and found nothing.');

	const moderator = await another(browser, page, 'moderator.letters');
	if (isPhone(page)) {
		await moderator.getByRole('button', { name: 'Menu, work is waiting' }).click();
	} else {
		await moderator.getByRole('button', { name: /^Team/ }).hover();
	}
	const inMenu = moderator.getByRole('banner').getByRole('link', { name: /^Inbox/ });
	await expect(inMenu).toContainText('for you');
	await inMenu.click();
	await expect(moderator.getByRole('heading', { level: 1 })).toContainText('Inbox');
	await isReadable(moderator, 'the inbox');
	await find(moderator, subject);
	await isReadable(moderator, 'a request in the inbox');

	await button(moderator, 'I’ll take it').click();
	await said(moderator, 'It’s yours.');
	await expect(button(moderator, 'Let it go')).toBeFocused();

	// A note, for the team only.
	await main(moderator).getByText('Internal note', { exact: true }).click();
	await expect(main(moderator).getByText('Only the team sees this')).toBeVisible();
	await write(box(moderator, 'Internal note'), secret);
	await isReadable(moderator, 'a note being written');
	await button(moderator, 'Add the note').click();
	await said(moderator, 'Your note is added.');
	await expect(main(moderator).getByRole('listitem').filter({ hasText: secret })).toContainText(
		'Internal note'
	);
	await page.goto(address, { waitUntil: 'networkidle' });
	await expect(main(page)).toContainText('Waiting for the team');
	expect(await page.content()).not.toContain(secret);
	const data = await page.request.get(`${address}/__data.json`);
	expect(await data.text()).not.toContain(secret);

	// Then the answer. The box is one for answers again.
	await write(box(moderator, 'Reply'), 'Not yet. **Soon.**');
	await button(moderator, 'Send').click();
	await said(moderator, `Sent. We’ll tell ${nameFor(page, 'asker')}.`);
	await expect(main(moderator).locator('.state').last()).toContainText('Answered');

	await open(page, '/problems');
	await page.getByRole('button', { name: /^Notifications/ }).click();
	const news = page.getByRole('link', { name: subject });
	await expect(news).toContainText('The team answered your request');
	await isReadable(page, 'a request in the bell');
	await news.click();
	await expect(main(page).getByRole('listitem').filter({ hasText: 'Aurora team' })).toContainText(
		'Not yet. Soon.'
	);
	await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
	await write(box(page, 'Your reply'), 'Thank you!');
	await button(page, 'Send').click();
	await said(page, 'Sent. We’ll tell you when the team answers.');

	// Whoever has it hears that they replied, then puts it away.
	await open(moderator, '/problems');
	await moderator.getByRole('button', { name: /^Notifications/ }).click();
	await moderator.getByRole('link', { name: subject }).click();
	await expect(main(moderator)).toContainText('Thank you!');
	await moderator.waitForLoadState('networkidle');
	await main(moderator).getByRole('combobox', { name: 'Topic' }).selectOption('Something else');
	await said(moderator, 'The topic is changed.');
	await button(moderator, 'Close it').click();
	await expect(main(moderator)).toContainText('Closed.');
	await isReadable(moderator, 'a closed request in the inbox');
	await open(page, address);
	await expect(main(page)).toContainText('The team closed it');
});

test('nobody else reads a request, nor its pictures', async ({ page, browser }) => {
	const subject = isPhone(page) ? 'My cat changed my name' : 'My dog changed my name';
	await signIn(page, nameFor(page, 'private'));
	await open(page, `/contact?topic=account&subject=${encodeURIComponent(subject)}`);
	await write(box(page, 'Your message'), 'Only for you.');
	await main(page)
		.locator('input[type="file"]')
		.setInputFiles(await picture(page, 'cat.png', '#886644'));
	await expect(added(page)).toHaveCount(1);
	await button(page, 'Send to the team').click();
	await expect(page).toHaveURL(/\/requests\/\d+$/);
	const image = main(page).locator('li img').last();
	await isDrawn(image);
	const files = await image.evaluate((one) => (one as HTMLImageElement).currentSrc);
	const mine = await page.request.get(files);
	expect(mine.status()).toBe(200);
	expect(mine.headers()['cache-control']).toBe('private, no-store');

	const number = /\d+$/.exec(page.url())?.[0] ?? '';
	const stranger = await another(browser, page, 'stranger');
	const developer = await another(browser, page, 'developer');
	for (const other of [stranger, developer]) {
		expect((await other.request.get(files)).status()).toBe(404);
		expect((await other.goto(`/requests/${number}`))?.status()).toBe(404);
		expect((await other.goto(`/inbox/${number}`))?.status()).not.toBe(200);
		await open(other, `/problems?q=${encodeURIComponent(subject)}`);
		await expect(other.getByRole('article').filter({ hasText: subject })).toHaveCount(0);
		await expect(other.getByRole('link', { name: 'Inbox' })).toHaveCount(0);
	}
	const visitor = await (await browser.newContext()).newPage();
	expect((await visitor.request.get(files)).status()).toBe(404);
	await visitor.goto(`/requests/${number}`);
	await expect(visitor).toHaveURL(/\/sign-in/);
});

test('the answers the team often gives are ready', async ({ page, browser }) => {
	const name = isPhone(page) ? 'Rain on a phone' : 'Rain on a desk';
	const subject = isPhone(page) ? 'Where are my wellies?' : 'Where is my umbrella?';
	const resident = await another(browser, page, 'rained');
	await ask(resident, subject, 'It rains.');

	await signIn(page, nameFor(page, 'community.ready'));
	await open(page, '/inbox/replies?edit=new');
	await button(page, 'Save').click();
	await expect(main(page).getByRole('alert')).toHaveText('Write a name first.');
	await box(page, 'Name').fill(name);
	await box(page, 'Reply').fill('Hi {name}, look *behind the door*.');
	await isReadable(page, 'a saved reply being written');
	await button(page, 'Save').click();
	await said(page, 'Saved.');
	await isReadable(page, 'the saved replies');

	await find(page, subject);
	await button(page, 'Saved replies').click();
	await isReadable(page, 'the saved replies of the box');
	await main(page).getByRole('button', { name }).click();
	const reply = box(page, 'Reply');
	await expect(reply).toBeFocused();
	await expect(reply).toHaveText(`Hi ${nameFor(page, 'rained')}, look behind the door.`);
	await button(page, 'Send').click();
	await said(page, 'Sent.');

	await open(page, '/inbox/replies');
	// On a slow connection too, "Undo" waits for the list: what comes back is a new reply.
	await page.route('**/__data.json*', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 400));
		await route.continue();
	});
	await button(page, `Remove “${name}”`).click();
	await said(page, `“${name}” is removed.`);
	await button(page, 'Undo').click();
	await expect(main(page).getByRole('heading', { name })).toBeVisible();
	await button(page, `Remove “${name}”`).click();
	await expect(main(page).getByRole('heading', { name })).toHaveCount(0);
});

test('it works without JavaScript', async ({ page, browser }) => {
	const subject = isPhone(page) ? 'No script on my phone' : 'No script on my desk';
	const plain = await another(browser, page, 'plain', false);
	await plain.goto('/contact');
	await button(plain, 'Send to the team').click();
	await expect(main(plain).getByRole('alert')).toHaveText('Choose what it is about first.');
	await main(plain).getByText('A question').click();
	await box(plain, 'Subject').fill(subject);
	await main(plain).locator('textarea[name="body"]').fill('Does this go?');
	await button(plain, 'Send to the team').click();
	await expect(main(plain).getByRole('heading', { level: 2, name: subject })).toBeVisible();
	const number = /\d+/.exec(new URL(plain.url()).pathname)?.[0] ?? '';

	const moderator = await another(browser, page, 'moderator.plain', false);
	await moderator.goto(`/inbox/${number}`);
	// An empty note comes back as a note, not as an answer.
	await main(moderator).getByText('Internal note', { exact: true }).click();
	await main(moderator)
		.getByRole('button', { name: /^(Send|Add the note)$/ })
		.click();
	await expect(main(moderator).getByRole('alert')).toBeVisible();
	await expect(main(moderator).getByRole('radio', { name: 'Internal note' })).toBeChecked();
	await main(moderator).getByText('Reply', { exact: true }).first().click();
	await main(moderator).locator('textarea[name="body"]').fill('It does.');
	await main(moderator)
		.getByRole('button', { name: /^(Send|Add the note)$/ })
		.click();
	await expect(main(moderator).getByRole('listitem').last()).toContainText('It does.');

	await plain.goto(`/requests/${number}`);
	await expect(main(plain)).toContainText('It does.');
	await button(plain, 'This is solved').click();
	await button(plain, 'Undo').or(button(plain, 'Reopen')).click();
	await expect(button(plain, 'This is solved')).toBeVisible();
});
