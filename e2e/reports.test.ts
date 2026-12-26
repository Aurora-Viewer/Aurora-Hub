import { expect, test, type Page } from '@playwright/test';
import { another, bring, isPhone, isReadable, nameFor, open, signIn, write } from './open.ts';

// What residents tell the moderators about a post or a comment. Each screen has its own posts: the two
// run at the same time on one hub, with one queue.

const main = (page: Page) => page.getByRole('main');
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
const line = (page: Page, text: string) =>
	main(page).locator('li[id^="comment-"]').filter({ hasText: text });
const ask = (page: Page) =>
	main(page).getByRole('group', { name: 'What is wrong with it?' }).first();

/** Posts a problem, and gives its address. */
async function postIt(page: Page, title: string) {
	await open(page, `/post?step=2&title=${encodeURIComponent(title)}`);
	await write(page.getByRole('textbox', { name: 'What happened?' }), 'It happens every day.');
	await page.getByRole('button', { name: 'Post my problem' }).click();
	const different = page.getByRole('button', { name: 'No, mine is different' });
	const posted = page.getByRole('heading', { level: 1, name: title });
	await expect(different.or(posted)).toBeVisible();
	if (await different.isVisible()) await different.click();
	await expect(posted).toBeVisible();
	await page.waitForLoadState('networkidle');
	return page.url();
}

async function comment(page: Page, text: string) {
	await write(page.getByRole('textbox', { name: 'Add a comment' }), text);
	await button(page, 'Comment').click();
	await expect(line(page, text)).toBeVisible();
}

test('a resident reports a post and a comment, and a moderator decides', async ({
	page,
	browser
}) => {
	const title = isPhone(page) ? 'Pillows argue about chess' : 'Lamps refuse the night shift';
	const rude = 'You are all fools.';
	await signIn(page, nameFor(page, 'shouter'));
	const address = await postIt(page, title);
	await comment(page, rude);
	// Nobody reports their own words.
	await expect(main(page).getByRole('link', { name: /^Report this/ })).toHaveCount(0);

	const reader = await another(browser, page, 'watcher');
	await open(reader, address);
	await link(reader, 'Report this comment to the moderators').click();
	await expect(ask(reader)).toBeFocused();
	await isReadable(reader, 'what is wrong with a comment');
	await reader.keyboard.press('Escape');
	await expect(link(reader, 'Report this comment to the moderators')).toBeFocused();
	await expect(reader).toHaveURL(address);

	await link(reader, 'Report this comment to the moderators').click();
	await button(reader, 'Send').click();
	await expect(main(reader).getByRole('alert')).toHaveText('Choose what is wrong first.');
	await main(reader).getByText('Something else').click();
	await expect(main(reader).getByRole('alert')).toHaveCount(0);
	await button(reader, 'Send').click();
	await expect(main(reader).getByRole('alert')).toHaveText('Say in a few words what is wrong.');
	const more = main(reader).getByRole('textbox', { name: 'Anything to add?' });
	await expect(more).toBeFocused();
	await main(reader).getByText('Insulting or hurtful').click();
	await more.fill('The last sentence.');
	await button(reader, 'Send').click();
	const waits = 'You told the moderators about this. One of them will look at it.';
	await expect(line(reader, rude).getByText(waits)).toBeFocused();
	await expect(link(reader, 'Report this comment to the moderators')).toHaveCount(0);
	await expect(reader).toHaveURL(address);

	await link(reader, 'Report this post to the moderators').click();
	await main(reader).getByText('Advertising or spam').click();
	await button(reader, 'Send').click();
	await expect(main(reader).getByText(waits)).toHaveCount(2);
	await isReadable(reader, 'a post that someone reported');

	// Its author sees nothing of it, and neither does a visitor.
	await page.reload();
	await expect(main(page).getByText('You told the moderators')).toHaveCount(0);
	const visitor = await (await browser.newContext()).newPage();
	await open(visitor, address);
	await expect(main(visitor).getByRole('link', { name: /^Report this/ })).toHaveCount(0);

	const moderator = await another(browser, page, 'moderator.reports');
	await open(moderator, address);
	await expect(main(moderator).getByRole('link', { name: /^Report this/ })).toHaveCount(0);
	await open(moderator, '/moderation');
	const said = main(moderator).getByRole('status');
	const about = `A comment on “${title}”`;
	await bring(moderator, about);
	await expect(main(moderator)).toContainText(rude);
	await expect(main(moderator)).toContainText('Someone says that it isn’t right');
	await expect(main(moderator)).toContainText('The last sentence.');
	await isReadable(moderator, 'a comment that was reported');
	await button(moderator, 'Hide this comment').click();
	await expect(said).toHaveText(`The comment on “${title}” is hidden.`);
	await open(reader, address);
	await expect(main(reader).getByText(rude)).toHaveCount(0);
	await button(moderator, 'Undo').click();
	await expect(said).toHaveText('Undone.');
	await open(reader, address);
	await expect(line(reader, rude)).toContainText(waits);
	await bring(moderator, about);
	await button(moderator, 'Hide this comment').click();

	await bring(moderator, title);
	await expect(main(moderator)).toContainText('Advertising or spam');
	await button(moderator, 'It’s fine').click();
	await expect(said).toContainText(`“${title}” stays.`);
	await open(reader, address);
	await expect(main(reader)).toContainText(
		'You told the moderators about this. They have looked at it.'
	);
});

test('what was reported can be reported again once its author changed it', async ({
	page,
	browser
}) => {
	test.slow();
	const title = isPhone(page) ? 'Badgers paint tall fences' : 'Violets whistle in traffic';
	await signIn(page, nameFor(page, 'rewriter'));
	const address = await postIt(page, title);
	const change = async (text: string) => {
		await open(page, `${address}/edit`);
		await write(page.getByRole('textbox', { name: 'What happened?' }), text);
		await button(page, 'Save').click();
		await expect(page).toHaveURL(address);
	};
	const reader = await another(browser, page, 'rereader');
	const report = async (why: string) => {
		await open(reader, address);
		await link(reader, 'Report this post to the moderators').click();
		await main(reader).getByText(why).click();
		await button(reader, 'Send').click();
		await expect(main(reader)).toContainText('One of them will look at it.');
	};
	await report('Advertising or spam');

	const moderator = await another(browser, page, 'moderator.again');
	const said = main(moderator).getByRole('status');
	await open(moderator, '/moderation');
	await bring(moderator, title);
	const card = main(moderator).locator('section');
	await expect(card.getByText('edited', { exact: true })).toHaveCount(0);

	// It changes while the moderator reads it: they see the new text before they answer.
	await change('It happens on Sundays.');
	await button(moderator, 'It’s fine').click();
	await expect(main(moderator).getByRole('alert')).toContainText('This changed in the meantime');
	await bring(moderator, title);
	await expect(card).toContainText('It happens on Sundays.');
	await expect(card.getByText('edited', { exact: true })).toBeVisible();
	await isReadable(moderator, 'a reported post that was edited');
	await button(moderator, 'It’s fine').click();
	await expect(said).toContainText(`“${title}” stays.`);
	await open(reader, address);
	await expect(main(reader)).toContainText('They have looked at it.');

	await change('You are all fools.');
	await report('Insulting or hurtful');
	await open(moderator, '/moderation');
	await bring(moderator, title);
	await expect(card).toContainText('Insulting or hurtful');
	await expect(card).not.toContainText('Advertising or spam');
	await button(moderator, 'Hide this post').click();
	await expect(said).toContainText(title);
});

test('reporting works without JavaScript', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Gloves learn the piano' : 'Fences dream of the sea';
	await signIn(page, nameFor(page, 'plainshouter'));
	const address = await postIt(page, title);
	await comment(page, 'Buy my fences.');

	const reader = await another(browser, page, 'plainwatcher', false);
	await reader.goto(address);
	await link(reader, 'Report this comment to the moderators').click();
	await link(reader, 'Cancel').click();
	await expect(reader).toHaveURL(address);
	await link(reader, 'Report this comment to the moderators').click();
	await reader.getByRole('radio', { name: 'Something else' }).check({ force: true });
	await button(reader, 'Send').click();
	await expect(main(reader).getByRole('alert')).toHaveText('Say in a few words what is wrong.');
	await expect(reader.getByRole('radio', { name: 'Something else' })).toBeChecked();
	await main(reader).getByRole('textbox', { name: 'Anything to add?' }).fill('It sells fences.');
	await button(reader, 'Send').click();
	await expect(line(reader, 'Buy my fences.')).toContainText('One of them will look at it.');

	const moderator = await another(browser, page, 'moderator.plainly', false);
	await moderator.goto('/moderation');
	const about = link(moderator, `A comment on “${title}”`);
	for (let turn = 0; turn < 40 && !(await about.isVisible()); turn += 1) {
		await link(moderator, 'Skip').click();
	}
	await button(moderator, 'It’s fine').click();
	await expect(main(moderator).getByRole('status')).toContainText(
		`The comment on “${title}” stays.`
	);
	await reader.goto(address);
	await expect(line(reader, 'Buy my fences.')).toContainText('They have looked at it.');
});
