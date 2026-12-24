import { expect, test, type Page } from '@playwright/test';
import { isReadable, open } from './open.ts';

// What came from the boards before the hub: nobody's name is on it, and its votes count.

/** Opens an idea from its list, which has to say as many votes as its page. */
async function openIdea(page: Page, title: string, votes: number) {
	const say = { name: `Sign in to say I want this, ${String(votes)} residents` };
	await open(page, `/ideas?q=${encodeURIComponent(title)}`);
	const line = page.getByRole('article').filter({ hasText: title });
	await expect(line.getByRole('link', say)).toHaveText(String(votes));
	await line.getByRole('link', { name: title }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(page.getByRole('main').getByRole('link', say)).toHaveText(String(votes));
}

const comments = (page: Page) =>
	page.getByRole('region', { name: 'Comments' }).getByRole('listitem');
/** Under the title, and on the comments that are shown. */
const signed = (page: Page, words: string) =>
	page.getByRole('article').getByText(words, { exact: true });

test('a post from before the hub says where it came from, with the votes it had', async ({
	page
}) => {
	await openIdea(page, 'Pin favourite landmarks on the mini-map', 133);
	// The two newest of the ten comments were written here, and one of the others by the team.
	await expect(comments(page).filter({ hasText: 'From Fider' })).toHaveCount(7);
	await expect(signed(page, 'From Fider')).toHaveCount(8);
	await expect(page.getByRole('article')).not.toContainText(/deleted account/i);
	const progress = page.getByRole('region', { name: 'How it’s going' });
	await progress.getByText('All steps').click();
	await expect(progress.getByRole('listitem').filter({ hasText: 'Posted' })).toContainText(
		'Posted on Fider'
	);
	const team = comments(page).filter({ hasText: 'We like it.' });
	await expect(team).toContainText('Aurora team');
	await expect(team).not.toContainText('The team');
	await isReadable(page, 'a post from Fider');

	await openIdea(page, 'Remember the camera angle of each place', 19);
	await expect(comments(page).filter({ hasText: 'From GitHub' })).toHaveCount(1);
	await expect(signed(page, 'From GitHub')).toHaveCount(2);
});
