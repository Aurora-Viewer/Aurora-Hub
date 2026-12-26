import { expect, test, type Page } from '@playwright/test';
import {
	another,
	askCode,
	CODE,
	holdBack,
	isDrawn,
	isPhone,
	isReadable,
	nameFor,
	open,
	picture,
	ready,
	signIn,
	typeCode,
	write
} from './open.ts';

const title = (page: Page) => page.getByRole('textbox', { name: 'Describe it in a few words' });
const whatHappened = (page: Page) => page.getByRole('textbox', { name: 'What happened?' });
const next = (page: Page) => page.getByRole('button', { name: /^(Next|None of these|Post mine)/ });
const post = (page: Page) => page.getByRole('button', { name: 'Post my problem' });

test('a visitor signs in on the way to posting, and finds their words again', async ({ page }) => {
	await open(page, '/ideas?q=dancing+teapots');
	await page.getByRole('link', { name: 'Sign in to post it' }).click();
	await expect(page.getByText('Sign in to suggest an idea.')).toBeVisible();
	await askCode(page, nameFor(page, 'dreamer'));
	await typeCode(page, CODE);
	await expect(title(page)).toHaveValue('dancing teapots');
	await expect(page.getByRole('radio', { name: 'Suggest an idea' })).toBeChecked();
});

test('someone who finds the same problem votes for it', async ({ page }) => {
	await signIn(page, nameFor(page, 'finder'));
	await page.getByRole('link', { name: 'Post', exact: true }).click();
	await next(page).click();
	await expect(page.getByRole('alert')).toContainText('Write a few words first');
	await expect(title(page)).toBeFocused();

	await title(page).pressSequentially('Sounds cut out when people talk');
	const similar = page.getByRole('region', { name: 'Is it one of these?' });
	const same = similar.getByRole('article', { name: 'Sounds cut out when many people talk' });
	await expect(same).toContainText('Very similar');
	await expect(same).toContainText('Both say');
	await expect(title(page)).toHaveValue('Sounds cut out when people talk');

	// Someone who does not look at the list is asked once.
	await title(page).press('Enter');
	const ask = page.getByRole('region', { name: 'Before you go on: is it this one?' });
	await expect(ask).toContainText('Sounds cut out when many people talk');
	await ask.getByRole('button', { name: 'Yes, add my vote there' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Sounds cut out when many people talk'
	);
	await expect(page.getByText('Thanks! Your vote is counted.')).toBeVisible();
});

test('Back finds the title again, however fast Enter came after it', async ({ page }) => {
	await signIn(page, nameFor(page, 'hasty'));
	await open(page, '/problems');
	await page.getByRole('link', { name: 'Post', exact: true }).click();
	await title(page).fill('Silver spoons sing at noon');
	await title(page).press('Enter');
	await expect(page.getByRole('heading', { name: 'Tell us more' })).toBeFocused();
	await page.goBack();
	await expect(title(page)).toBeVisible();
	await expect(title(page)).toHaveValue('Silver spoons sing at noon');
	// One step back is the list, not the first step again.
	await page.goBack();
	await expect(page).toHaveURL('/problems');
});

test('someone reports a new problem, with its pictures', async ({ page, browser }) => {
	const name = isPhone(page) ? 'Purple squirrels eat my sandwich' : 'Yellow kites vanish overnight';
	await signIn(page, nameFor(page, 'reporter'));
	await open(page, '/post');
	await title(page).fill(name);
	await title(page).press('Enter');
	await expect(page.getByRole('heading', { name: 'Tell us more' })).toBeFocused();
	await expect(page).toHaveTitle(/^Report a problem/);

	await post(page).click();
	await expect(page.getByRole('alert')).toHaveText('Tell us what happened first.');
	await expect(whatHappened(page)).toBeFocused();
	await ready(whatHappened(page));
	await whatHappened(page).pressSequentially('It was **there**, then gone.');
	await whatHappened(page).press('Enter');
	await whatHappened(page).pressSequentially('- one');
	await whatHappened(page).press('Enter');
	await whatHappened(page).pressSequentially('two');
	await expect(whatHappened(page).getByRole('listitem')).toHaveCount(2);

	const files = page.locator('input[type="file"]').first();
	await files.setInputFiles([
		await picture(page, 'red.png', '#dc2626'),
		await picture(page, 'blue.png', '#2563eb'),
		{ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }
	]);
	await expect(page.getByRole('alert')).toContainText('We can’t read “notes.png”');
	const added = page.getByRole('list', { name: 'Your pictures' }).getByRole('listitem');
	await expect(added).toHaveCount(2);
	await added.nth(1).getByRole('checkbox', { name: 'Adult content' }).check();

	await page
		.getByRole('textbox', { name: 'How can we see it too?' })
		.fill('1. Look up\n2. Wait for the night');
	const viewer = page.getByRole('textbox', { name: 'Your Aurora version' });
	await viewer.fill('Aurora Viewer 0.9.16\nOS version: Linux\nRegion: A secret place');

	// The first step can be seen again without losing the second.
	await page.getByRole('link', { name: 'Back', exact: true }).click();
	await expect(title(page)).toBeFocused();
	await title(page).fill(`${name}!`);
	await next(page).click();
	await expect(whatHappened(page)).toContainText('It was there, then gone.');
	await expect(added).toHaveCount(2);

	await post(page).click();
	await expect(page.getByText('Thank you! It’s posted.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${name}!`);
	await expect(page.getByRole('button', { name: 'Me too, 1 resident' })).toBeVisible();

	// Someone else reads it.
	const elsewhere = await browser.newContext();
	const reader = await elsewhere.newPage();
	await open(reader, page.url());
	const text = reader.getByRole('main');
	await expect(text.getByRole('strong').filter({ hasText: 'there' })).toBeVisible();
	await expect(text.getByRole('listitem').filter({ hasText: 'Wait for the night' })).toBeVisible();
	await expect(text).toContainText('Aurora version: Aurora Viewer 0.9.16 · Linux');
	await expect(text).not.toContainText('secret');
	await isDrawn(reader.getByRole('link', { name: 'Open picture 1 of 2 in full' }).locator('img'));
	await expect(reader.getByRole('link', { name: 'Open picture 2 of 2 in full' })).toHaveCount(0);
	await reader.getByRole('link', { name: 'Show', exact: true }).click();
	await reader.getByRole('link', { name: 'Open picture 2 of 2 in full' }).click();
	const full = reader.getByRole('dialog');
	await isDrawn(full.getByRole('img', { name: 'Picture 2 of 2' }));
	await reader.keyboard.press('ArrowLeft');
	await isDrawn(full.getByRole('img', { name: 'Picture 1 of 2' }));
	await reader.keyboard.press('Escape');
	await expect(full).toBeHidden();
	await reader.getByRole('button', { name: 'Hide' }).click();
	await expect(reader.getByRole('link', { name: 'Show', exact: true })).toBeVisible();
	await elsewhere.close();
});

test('a text that says the same as another post goes there', async ({ page }) => {
	await signIn(page, nameFor(page, 'joiner'));
	await open(page, '/post?title=My+legs+go+alone&step=2');
	const words = 'Typing in chat moves my avatar: when the chat bar loses the focus, W and A walk.';
	await write(whatHappened(page), words);
	await post(page).click();
	const ask = page.getByRole('region', { name: /^Before we post it/ });
	await expect(ask).toContainText('Typing in chat moves my avatar');
	await expect(ask.getByRole('heading', { level: 2 })).toBeFocused();
	await ask.getByRole('button', { name: 'Yes, add my vote there' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Typing in chat moves my avatar'
	);
	await expect(page.getByText('your details are in the comments')).toBeVisible();
	const comments = page.getByRole('region', { name: 'Comments' }).getByRole('listitem');
	await expect(comments.filter({ hasText: nameFor(page, 'joiner') })).toContainText('W and A walk');
});

test('a text that only looks the same is posted, once its author says so', async ({ page }) => {
	await signIn(page, nameFor(page, 'other'));
	const [name, words] = isPhone(page)
		? ['Tango with penguins', 'The media stream keeps playing after leaving the parcel.']
		: ['Waltz with otters', 'The water looks pixelated far away.'];
	await open(page, `/post?title=${encodeURIComponent(name)}&step=2`);
	await write(whatHappened(page), words);
	await post(page).click();
	await page.getByRole('button', { name: 'No, mine is different' }).click();
	await expect(page.getByText('Thank you! It’s posted.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);

	// The same person comes back with it another day.
	const first = page.url();
	await open(page, `/post?title=${encodeURIComponent(name)}&step=2`);
	await write(whatHappened(page), 'Here it is again.');
	await post(page).click();
	await page.getByRole('button', { name: 'Yes, add my details there' }).click();
	await expect(page).toHaveURL(first);
	const comments = page.getByRole('region', { name: 'Comments' }).getByRole('listitem');
	await expect(comments).toHaveText([/Here it is again\./]);
});

test('someone corrects what they posted, until the team starts on it', async ({
	page,
	browser
}) => {
	test.slow();
	const [name, better] = isPhone(page)
		? ['Marbel statues whisper', 'Marble statues whisper']
		: ['Copper umbrelas fold', 'Copper umbrellas fold'];
	await signIn(page, nameFor(page, 'corrector'));
	await open(page, `/post?title=${encodeURIComponent(name)}&step=2`);
	await write(whatHappened(page), 'At noon.');
	await page
		.locator('input[type="file"]')
		.first()
		.setInputFiles([await picture(page, 'red.png', '#dc2626')]);
	await post(page).click();
	await expect(page.getByText('Thank you! It’s posted.')).toBeVisible();
	const main = page.getByRole('main');
	const address = page.url();

	const pencil = page.getByRole('link', { name: 'Correct what you wrote' });
	await pencil.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Correct what you wrote');
	const newTitle = page.getByRole('textbox', { name: 'Title' });
	const save = page.getByRole('button', { name: 'Save' });
	await expect(newTitle).toHaveValue(name);
	await ready(whatHappened(page));
	await isReadable(page, 'the page that corrects a post');
	await newTitle.fill(' ');
	await save.click();
	await expect(page.getByRole('alert')).toHaveText('Write a title first.');
	await expect(newTitle).toBeFocused();
	await newTitle.fill(better);
	await write(whatHappened(page), 'At **midnight**.');
	const pictures = page.getByRole('list', { name: 'Your pictures' }).getByRole('listitem');
	await expect(pictures).toHaveCount(1);
	// Someone who goes away by mistake is asked first.
	await Promise.all([
		page.waitForEvent('dialog').then((dialog) => dialog.dismiss()),
		page.getByRole('link', { name: 'Cancel' }).click()
	]);
	await save.click();
	await expect(page).toHaveURL(address);
	await expect(page.getByText('Your changes are saved.')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(better);
	await expect(main).toContainText('At midnight.');
	await expect(main.getByText('edited', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open picture 1 of 1 in full' })).toBeVisible();

	// Someone else sees that it was edited, and cannot change it.
	const manager = await another(browser, page, 'manager.corrects');
	await open(manager, address);
	await expect(manager.getByText('edited', { exact: true })).toBeVisible();
	await expect(manager.getByRole('link', { name: 'Correct what you wrote' })).toHaveCount(0);
	await open(manager, `${address}/edit`);
	await expect(manager).toHaveURL(address);

	// The team starts on it while its author writes.
	await pencil.click();
	await write(whatHappened(page), 'At one in the morning.');
	const team = manager.getByRole('region', { name: 'For the team' });
	await team.getByRole('button', { name: 'Change the status' }).click();
	await team.getByRole('button', { name: 'Looking into it', exact: true }).click();
	await expect(manager.locator('[aria-current="step"]')).toContainText('Looking into it');
	await save.click();
	await expect(page.getByRole('alert')).toContainText('It can’t be changed any more');
	await expect(whatHappened(page)).toHaveText('At one in the morning.');
	await Promise.all([
		page.waitForEvent('dialog').then((dialog) => dialog.accept()),
		page.getByRole('link', { name: 'Cancel' }).click()
	]);
	await expect(page).toHaveURL(address);
	await expect(main).toContainText('At midnight.');
	await expect(pencil).toHaveCount(0);
	await manager.context().close();
});

test('what is typed in a correction survives a reload, and nothing changed says nothing', async ({
	page
}) => {
	const title = isPhone(page) ? 'Walruses knit thick socks' : 'Zeppelins taste of cinnamon';
	await signIn(page, nameFor(page, 'reloader'));
	await open(page, `/post?title=${encodeURIComponent(title)}&step=2`);
	await write(whatHappened(page), 'At noon.');
	await post(page).click();
	await expect(page.getByText('Thank you! It’s posted.')).toBeVisible();
	const address = page.url();
	const save = page.getByRole('button', { name: 'Save' });
	const saved = page.getByText('Your changes are saved.');

	await open(page, `${address}/edit`);
	await ready(whatHappened(page));
	await save.click();
	await expect(page).toHaveURL(address);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(saved).toHaveCount(0);

	await open(page, `${address}/edit`);
	await page.getByRole('textbox', { name: 'Title' }).fill(`${title} again`);
	await write(whatHappened(page), 'At **midnight**.');
	page.once('dialog', (dialog) => void dialog.accept());
	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(`${title} again`);
	await expect(whatHappened(page)).toHaveText('At midnight.');
	await save.click();
	await expect(page).toHaveURL(address);
	await expect(saved).toBeVisible();
	await expect(page.getByRole('main')).toContainText('At midnight.');

	// Back does not bring the typed text over the one that is saved.
	await open(page, `${address}/edit`);
	await write(whatHappened(page), 'At one.');
	await save.click();
	await expect(saved).toBeVisible();
	await page.goBack();
	await expect(whatHappened(page)).toHaveText('At one.');
	await save.click();
	await expect(page).toHaveURL(address);
	await expect(saved).toHaveCount(0);
	// The draft of a new post is another one.
	await open(page, '/post?step=2&title=Something+else');
	await expect(whatHappened(page)).toHaveText('');
});

test('leaving with something written asks first', async ({ page }) => {
	await signIn(page, nameFor(page, 'leaver'));
	await open(page, '/post?title=Left+halfway&step=2');
	await write(whatHappened(page), 'Half a sentence');
	// A reload keeps it.
	page.once('dialog', (dialog) => void dialog.accept());
	await page.reload();
	await expect(whatHappened(page)).toHaveText('Half a sentence');
	// The question comes a moment after the click.
	const leave = (answer: 'dismiss' | 'accept') =>
		Promise.all([
			page.waitForEvent('dialog').then((dialog) => dialog[answer]()),
			page.getByRole('link', { name: 'Aurora Hub' }).first().click()
		]);
	await leave('dismiss');
	await expect(whatHappened(page)).toHaveText('Half a sentence');
	await leave('accept');
	await expect(page).toHaveURL(/\/problems$/);
});

test('the editor goes on where someone is already typing', async ({ page }) => {
	await signIn(page, nameFor(page, 'early'));
	const box = whatHappened(page);
	const come = await holdBack(page);
	await page.goto('/post?title=Quick+fingers&step=2', { waitUntil: 'commit' });
	await box.focus();
	await box.pressSequentially('Before ');
	expect(await box.evaluate((one) => one.tagName)).toBe('TEXTAREA');
	come();
	await expect(page.getByRole('button', { name: 'Bold' })).toBeVisible();
	await page.keyboard.type('and after');
	await expect(box).toHaveText('Before and after');
	expect(await box.evaluate((one) => one.tagName)).toBe('DIV');
});

test('the buttons of the editor work with the keyboard', async ({ page }) => {
	await signIn(page, nameFor(page, 'typist'));
	await open(page, '/post?title=Only+a+try&step=2');
	const box = whatHappened(page);
	await ready(box);
	await box.pressSequentially('a word');
	await box.press('Control+a');
	await box.press('Control+b');
	await expect(box.getByRole('strong')).toHaveText('a word');
	const bold = page.getByRole('button', { name: 'Bold' });
	await expect(bold).toHaveAttribute('aria-pressed', 'true');
	await box.press('Control+k');
	const address = page.getByRole('textbox', { name: 'Address of the link' });
	await expect(address).toBeFocused();
	await address.fill('two words');
	await address.press('Enter');
	await expect(page.getByRole('alert')).toHaveText('This is not a web address.');
	await address.fill('example.com/help');
	await address.press('Enter');
	await expect(box.getByRole('link')).toHaveAttribute('href', 'https://example.com/help');
	await expect(box).toBeFocused();

	await bold.focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('button', { name: 'Italic' })).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowLeft');
	await expect(page.getByRole('button', { name: 'Add pictures' })).toBeFocused();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('posting still works', async ({ page }) => {
		const name = isPhone(page) ? 'Silent bells ring twice' : 'Wooden clouds rain nails';
		await page.goto('/post');
		await askCode(page, nameFor(page, 'plain'));
		await page.getByLabel('Your 6-digit code').fill(CODE);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await title(page).fill(name);
		await next(page).click();
		await post(page).click();
		await expect(page.getByRole('alert')).toHaveText('Tell us what happened first.');
		await whatHappened(page).fill('It **did**.');
		await post(page).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await expect(page.getByRole('main').getByRole('strong').first()).toHaveText('did');

		await page.getByRole('link', { name: 'Correct what you wrote' }).click();
		await expect(whatHappened(page)).toHaveValue('It **did**.');
		await whatHappened(page).fill('');
		await page.getByRole('textbox', { name: 'Title' }).fill(`${name}!`);
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('alert')).toHaveText('Tell us what happened first.');
		await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(`${name}!`);
		await whatHappened(page).fill('It did.');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${name}!`);
		await expect(page.getByRole('main').getByText('edited', { exact: true })).toBeVisible();
	});
});
