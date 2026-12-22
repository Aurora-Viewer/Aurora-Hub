import type { Page } from '@playwright/test';

/** Opens a page and waits until its buttons and fields answer. */
export async function open(page: Page, address: string) {
	await page.goto(address);
	await page.waitForLoadState('networkidle');
}

/** Signs in on a hub of a PC, where the code is always the same. */
export async function signIn(page: Page, name: string) {
	await open(page, '/sign-in');
	await page.getByRole('textbox').fill(name);
	await page.locator('form[action^="?/send"] button').click();
	await page.locator('#code').pressSequentially('482913');
	await page.waitForURL('/problems');
}
