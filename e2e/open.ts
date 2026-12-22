import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/** Opens a page and waits until its buttons and fields answer. */
export async function open(page: Page, address: string) {
	await page.goto(address);
	await page.waitForLoadState('networkidle');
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
	const { violations } = await new AxeBuilder({ page }).analyze();
	expect(
		violations.map(({ id, nodes }) => [id, nodes[0]?.html]),
		address
	).toEqual([]);
	const wider = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(wider, `${address} scrolls sideways`).toBe(0);
}

/** A name for each screen: the two run at the same time on one hub, with one count of the tries. */
export const nameFor = (page: Page, name: string) =>
	`${name}.${isPhone(page) ? 'phone' : 'desktop'}`;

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
