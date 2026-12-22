import { expect, test, type Page } from '@playwright/test';
import { isReadable, open, signIn } from '../open.ts';

// One post is on top of the wall of the team, for everyone at once.

const main = (page: Page) => page.getByRole('main');
const card = (page: Page, words: string) =>
	main(page).getByRole('article').filter({ hasText: words });
const first = (page: Page) => main(page).getByRole('article').first();

test('a project manager pins one post at a time', async ({ page }) => {
	const [pinned, other] = ['This wall is for us', 'Away until Monday'];
	await signIn(page, 'manager');
	await open(page, '/feed');
	await expect(first(page)).toContainText(pinned);
	await card(page, other).getByRole('button', { name: 'Pin on top' }).click();
	await expect(first(page)).toContainText(other);
	await expect(first(page)).toContainText('Pinned');
	const unpin = main(page).getByRole('button', { name: 'Unpin' });
	await expect(unpin).toHaveCount(1);
	await expect(unpin).toBeFocused();
	await isReadable(page, 'a pinned post');

	await unpin.click();
	await expect(unpin).toHaveCount(0);
	await expect(card(page, other).getByRole('button', { name: 'Pin on top' })).toBeFocused();

	await card(page, pinned).getByRole('button', { name: 'Pin on top' }).click();
	await expect(first(page)).toContainText(pinned);
});
