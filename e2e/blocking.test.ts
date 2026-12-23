import { expect, test, type Page } from '@playwright/test';
import { another, bring, isPhone, isReadable, nameFor, open, signIn, write } from './open.ts';

// Someone who only reads for a while. Each test blocks its own person, from an idea of theirs: other
// tests count the problems.

const main = (page: Page) => page.getByRole('main');
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
const line = (page: Page, text: string) =>
	main(page).getByRole('listitem').filter({ hasText: text });
const strip = (page: Page) => page.getByRole('complementary', { name: 'You can only read' });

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

test('a moderator blocks someone, who reads why and cannot write', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Teapots run for mayor' : 'Umbrellas start a choir';
	const rude = 'What a stupid idea.';
	const name = nameFor(page, 'heckler');
	await signIn(page, name);
	const address = await postIt(page, title);
	await write(page.getByRole('textbox', { name: 'Add a comment' }), rude);
	await button(page, 'Comment').click();
	await expect(page.getByText('Your comment is posted.')).toBeVisible();

	// From what is hidden only.
	const moderator = await another(browser, page, 'moderator.block');
	await open(moderator, address);
	await expect(link(moderator, `Block ${name}`)).toHaveCount(0);
	await link(moderator, 'Hide this comment').click();
	await button(moderator, 'Hide it').click();
	await link(moderator, `Block ${name}`).click();
	await expect(main(moderator).getByRole('heading', { name: `Block ${name}?` })).toBeVisible();
	await expect(link(moderator, `A comment on “${title}”`)).toBeVisible();
	await isReadable(moderator, 'blocking someone');

	// Not without a reason.
	await button(moderator, `Block ${name}`).click();
	await expect(main(moderator).getByRole('alert')).toHaveText('Choose why first.');
	await main(moderator).getByRole('region').getByText('Something else').click();
	await button(moderator, `Block ${name}`).click();
	await expect(main(moderator).getByRole('alert')).toHaveText('Say in a few words why.');
	await main(moderator).getByRole('region').getByText('Insulting or hurtful').click();
	await main(moderator)
		.getByRole('textbox', { name: 'A few words for them' })
		.fill('Be kind, please.');
	await expect(main(moderator).getByRole('radio', { name: '7 days' })).toBeChecked();
	await main(moderator).getByText('30 days').click();

	// They were writing meanwhile.
	await write(page.getByRole('textbox', { name: 'Add a comment' }), 'And another thing!');
	await button(moderator, `Block ${name}`).click();
	await expect(main(moderator)).toContainText(`${name} is blocked until`);
	await expect(moderator).toHaveURL('/moderation/blocked');
	await expect(line(moderator, name)).toContainText('Be kind, please.');
	await isReadable(moderator, 'the blocked people');

	await button(page, 'Comment').click();
	await expect(main(page).getByRole('alert')).toHaveText(
		'A moderator blocked you. You can read, but not write.'
	);
	await expect(page.getByRole('textbox', { name: 'Add a comment' })).toContainText(
		'And another thing!'
	);

	await open(page, address);
	await expect(strip(page)).toContainText('A moderator blocked you until');
	await expect(strip(page)).toContainText('Insulting or hurtful: Be kind, please.');
	await expect(page.getByRole('textbox', { name: 'Add a comment' })).toHaveCount(0);
	await isReadable(page, 'a post, for someone who is blocked');
	await open(page, '/profile/settings');
	await expect(page.locator('input[type="file"]')).toHaveCount(0);

	// The team still hears them.
	await strip(page).getByRole('link', { name: 'Contact the team' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Contact the team' })).toBeVisible();
	await expect(main(page).getByRole('button', { name: 'Send' })).toBeVisible();
	await expect(strip(page).getByRole('link')).toHaveCount(0);
	await isReadable(page, 'contact, for someone who is blocked');

	// One moderator forgives, and takes it back.
	await button(moderator, `Unblock ${name}`).click();
	await expect(main(moderator)).toContainText(`${name} can write again.`);
	await expect(line(moderator, name)).toHaveCount(0);
	await button(moderator, 'Undo').click();
	await expect(main(moderator)).toContainText(`${name} is still blocked.`);
	await button(moderator, `Unblock ${name}`).click();
	await expect(line(moderator, name)).toHaveCount(0);
	await open(page, address);
	await expect(strip(page)).toHaveCount(0);
	await expect(page.getByRole('textbox', { name: 'Add a comment' })).toBeVisible();
});

test('someone is blocked from the queue, without JavaScript', async ({ page, browser }) => {
	const title = isPhone(page) ? 'Spoons demand a holiday' : 'Forks publish a magazine';
	const name = nameFor(page, 'peddler');
	await signIn(page, name);
	const address = await postIt(page, title);
	const reader = await another(browser, page, 'bystander');
	await open(reader, address);
	await link(reader, 'Report this post to the moderators').click();
	await main(reader).getByText('Advertising or spam').click();
	await button(reader, 'Send').click();
	await expect(main(reader)).toContainText('You told the moderators about this.');

	const moderator = await another(browser, page, 'moderator.plain', false);
	await moderator.goto('/moderation');
	await bring(moderator, title);
	await button(moderator, 'Hide this post').click();
	await link(moderator, `Block ${name}`).click();
	const asking = main(moderator).getByRole('region');
	await asking.getByText('Advertising or spam').click();
	await asking.getByText('Until a moderator unblocks them').click();
	await button(moderator, `Block ${name}`).click();
	await expect(main(moderator)).toContainText(`${name} is blocked.`);
	await expect(line(moderator, name)).toContainText('Advertising or spam');
	await expect(line(moderator, name)).toContainText('Until a moderator unblocks them');

	await open(page, '/problems');
	await expect(strip(page)).toContainText(
		'A moderator blocked you: you can read, but not write. Advertising or spam.'
	);

	// The queue says that there is someone, and the same post finds them blocked already.
	await moderator.goto('/moderation');
	await expect(main(moderator).getByRole('link', { name: /^\d+ blocked p/ })).toBeVisible();
	await moderator.goto(`/moderation/blocked?post=${address.split('/').at(-1) ?? ''}`);
	await expect(main(moderator).getByRole('alert')).toHaveText(`${name} is already blocked.`);
	await button(moderator, `Unblock ${name}`).click();
	await expect(main(moderator)).toContainText(`${name} can write again.`);
	await expect(line(moderator, name)).toHaveCount(0);
});

test('the page is for moderators, and never about the team', async ({ page, browser }) => {
	await signIn(page, nameFor(page, 'passerby'));
	expect((await page.goto('/moderation/blocked'))?.status()).toBe(403);
	const moderator = await another(browser, page, 'moderator.own');
	const title = isPhone(page) ? 'Curtains write memoirs' : 'Rugs study astronomy';
	const mine = await postIt(moderator, title);
	await open(moderator, `/moderation/blocked?post=${mine.split('/').at(-1) ?? ''}`);
	await expect(main(moderator).getByRole('alert')).toContainText('This person can’t be blocked.');
	await expect(main(moderator).getByRole('heading', { name: /^Block / })).toHaveCount(0);
});
