import AxeBuilder from '@axe-core/playwright';
import { expect, type Browser, type Locator, type Page } from '@playwright/test';

/** Opens a page and waits until its buttons and fields answer. */
export async function open(page: Page, address: string) {
	await page.goto(address);
	await page.waitForLoadState('networkidle');
	await unfold(page);
}

/** The part of a post that only the team has. */
export const team = (page: Page) => page.getByRole('region', { name: 'For the team' });

/** On a phone, that part is folded. Its words are not looked at: some pages are in French. */
export async function unfold(page: Page) {
	const fold = page.locator('.team-half h2 button[aria-expanded="false"]');
	if (await fold.isVisible()) await fold.click();
}

/** Its three dots, and what is done less often behind them. */
export const dots = (page: Page) => team(page).locator('summary');
export async function more(page: Page, name: string) {
	await dots(page).click();
	await team(page).locator('details').getByText(name, { exact: true }).click();
}

/** Waits for the editor: until it is there, a plain field holds its place. */
export async function ready(box: Locator) {
	await expect(box).toHaveAttribute('contenteditable', 'true');
}

/** Writes in the editor, in place of what it holds. */
export async function write(box: Locator, text: string) {
	await ready(box);
	await box.fill(text);
}

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1000;

/** The scripts of the pages come late, as on a slow connection. Gives what lets them come. */
export async function holdBack(page: Page) {
	let come = () => {};
	const late = new Promise<void>((resolve) => (come = resolve));
	await page.route(/\.(m?js|ts|svelte)(\?|$)/, async (route) => {
		await late;
		await route.continue();
	});
	return come;
}

/** Nothing keeps anyone from reading it, and it does not scroll sideways. */
export async function isReadable(page: Page, address: string) {
	// What is still fading in has not its colours yet, and news can come at any time.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	// A bar that stays at the bottom of a phone hides a line of the page, and its colour would be taken
	// for what that line is on. It goes to its own place, at the end, while everything is looked at.
	const bars = await page.evaluateHandle(() =>
		[...document.querySelectorAll<HTMLElement>('main *')].filter((one) => {
			const { position, bottom } = getComputedStyle(one);
			return position === 'sticky' && bottom !== 'auto';
		})
	);
	await bars.evaluate((all) => all.forEach((bar) => (bar.style.position = 'static')));
	const { violations } = await new AxeBuilder({ page }).analyze();
	await bars.evaluate((all) => all.forEach((bar) => (bar.style.position = '')));
	expect(
		violations.map(({ id, nodes }) => [id, nodes[0]?.html]),
		address
	).toEqual([]);
	const wider = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(wider, `${address} scrolls sideways`).toBe(0);
	// Words in a column of a letter or two pass all of that, and nobody can read them.
	const crushed = await page.evaluate(() => {
		/** Only a screen reader says it. */
		const isCutOut = (one: Element | null): boolean =>
			!!one && (getComputedStyle(one).clipPath !== 'none' || isCutOut(one.parentElement));
		const found: string[] = [];
		const range = document.createRange();
		const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		while (texts.nextNode()) {
			const words = texts.currentNode.textContent?.trim() ?? '';
			if (words.length < 12) continue;
			range.selectNodeContents(texts.currentNode);
			const { width, height } = range.getBoundingClientRect();
			if (height > width * 3 && !isCutOut(texts.currentNode.parentElement)) found.push(words);
		}
		return found;
	});
	expect(crushed, `${address} has words in a column too narrow for them`).toEqual([]);
}

/**
 * A name for each screen: the two run at the same time on one hub, with one count of the tries.
 * "moderator.mornings" is a moderator for one test only: a name has one dot at most.
 */
export const nameFor = (page: Page, name: string) =>
	`${name}${name.includes('.') ? '' : '.'}${isPhone(page) ? 'phone' : 'desktop'}`;

// On a PC, sign-in is a made-up one (src/lib/server/sign-in/pretend.ts): every name exists except
// "nobody", and the code is always the same.
export const CODE = '482913';

export async function askCode(page: Page, name: string) {
	await page.getByRole('textbox', { name: 'Your Second Life username' }).fill(name);
	await page.getByRole('button', { name: 'Send me a code' }).click();
}

/** Types the code like a person: the page checks it at the sixth digit. */
export async function typeCode(page: Page, code: string) {
	await expect(page.getByLabel('Your 6-digit code')).toBeFocused();
	await page.keyboard.type(code);
}

/** Signs in from the sign-in page, in any language. */
export async function signIn(page: Page, name: string) {
	await open(page, '/sign-in');
	await page.getByRole('textbox').fill(name);
	await page.locator('form[action^="?/send"] button').click();
	await page.locator('#code').pressSequentially(CODE);
	await page.waitForURL('/problems');
}

/** The bell looks for news, as it does every ten seconds: the page gets its data again. */
export async function lookForNews(page: Page) {
	const came = page.waitForResponse((answer) => answer.url().includes('__data.json'));
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await came;
}

/** Someone else, on a screen of the same size. */
export async function another(
	browser: Browser,
	page: Page,
	name: string,
	javaScriptEnabled = true
) {
	const other = await (
		await browser.newContext({ viewport: page.viewportSize(), javaScriptEnabled })
	).newPage();
	if (javaScriptEnabled) await signIn(other, nameFor(page, name));
	else {
		await other.goto('/sign-in');
		await askCode(other, nameFor(page, name));
		await other.getByLabel('Your 6-digit code').fill(CODE);
		await other.getByRole('button', { name: 'Sign in', exact: true }).click();
		await other.waitForURL('/problems');
	}
	return other;
}

/** In the moderation queue, passes what the other tests left there, up to this post. */
export async function bring(page: Page, title: string) {
	const main = page.getByRole('main');
	const mine = main.locator('section').getByRole('link', { name: title, exact: true });
	// The queue may still be on its way: the address of the page before would say nothing of a "Skip".
	await expect(page).toHaveURL(/\/moderation(\?|$)/);
	for (let turn = 0; turn < 40 && !(await mine.isVisible()); turn += 1) {
		const before = page.url();
		await main.getByRole('link', { name: 'Skip', exact: true }).click();
		await expect(page).not.toHaveURL(before);
	}
	await expect(mine).toBeVisible();
}

/** A picture of one colour, as someone would choose it on their computer. */
export async function picture(page: Page, name: string, colour: string) {
	const address = await page.evaluate((fill) => {
		const canvas = document.createElement('canvas');
		canvas.width = 1200;
		canvas.height = 700;
		const context = canvas.getContext('2d');
		if (context) context.fillStyle = fill;
		context?.fillRect(0, 0, 1200, 700);
		return canvas.toDataURL('image/png');
	}, colour);
	const buffer = Buffer.from(address.split(',')[1] ?? '', 'base64');
	return { name, mimeType: 'image/png', buffer };
}

/** The picture is there, and not only its frame. */
export async function isDrawn(image: Locator) {
	// Far down the page, it comes when the reader gets there.
	await image.scrollIntoViewIfNeeded();
	await expect
		.poll(() => image.evaluate((one) => (one as HTMLImageElement).naturalWidth))
		.toBeGreaterThan(0);
}

/** A founder connects the hub to the made-up GitHub, or disconnects it: there is one for everyone. */
export async function connectGitHub(page: Page, isWanted: boolean) {
	await open(page, '/settings');
	const main = page.getByRole('main');
	if (isWanted) {
		await main.getByRole('button', { name: 'Connect GitHub' }).click();
		await page.waitForURL(/github=connected/);
		return page.waitForLoadState('networkidle');
	}
	await main.getByRole('button', { name: 'Disconnect GitHub' }).click();
	await main.getByRole('button', { name: 'Yes, disconnect' }).click();
	await expect(main).toContainText('Disconnected.');
}
