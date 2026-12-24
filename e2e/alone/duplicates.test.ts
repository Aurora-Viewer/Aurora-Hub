import { expect, test, type Page } from '@playwright/test';
import { bring, isReadable, lookForNews, open, signIn } from '../open.ts';

// The AI compares the posts from before the hub once: there is one connection for the whole hub.

const main = (page: Page) => page.getByRole('main');

test('a founder has the posts from before the hub compared', async ({ page }) => {
	test.setTimeout(90_000);
	await signIn(page, 'founder.comparing');
	await open(page, '/settings');
	const title = main(page).getByRole('heading', { name: 'Posts from before the hub' });
	// Nothing to start while the AI is not connected.
	await expect(title).toHaveCount(0);
	await main(page).getByLabel('Key of the team’s Anthropic account').fill('sk-ant-made-up-key');
	await main(page).getByRole('button', { name: 'Connect', exact: true }).click();

	// It says what it costs, and asks once.
	await expect(main(page)).toContainText(
		/are not compared yet\.\s+It costs less than \$1, and \$\d+/
	);
	const start = main(page).getByRole('button', { name: 'Look for duplicates' });
	await start.click();
	const asking = main(page).getByRole('group', { name: /^Compare \d+ posts for less than \$1\?/ });
	await expect(asking).toBeFocused();
	await isReadable(page, 'the question before comparing');
	await page.keyboard.press('Escape');
	await expect(start).toBeFocused();
	await start.click();
	await asking.getByRole('button', { name: 'Yes, start' }).click();
	await expect(main(page)).toContainText('It started.');
	const stop = main(page).getByRole('button', { name: 'Stop', exact: true });
	await expect(stop).toBeFocused();

	// The page follows it by itself, to the end, even when the bell looks for news more often.
	await page.evaluate(() => {
		setInterval(() => document.dispatchEvent(new Event('visibilitychange')), 3000);
	});
	await expect(main(page)).toContainText(/All of them are compared\.\s+1 pair proposed\./, {
		timeout: 45_000
	});
	await expect(start.or(stop)).toHaveCount(0);
	await isReadable(page, 'the posts that are compared');

	// People decide, in the queue. It is left as it was, for the other tests.
	await main(page).getByRole('link', { name: 'Open the queue' }).click();
	await bring(page, 'Pin favourite landmarks on the mini-map');
	const card = main(page).locator('section');
	await expect(card).toContainText('Both want the mini-map to stay the way they set it.');
	await card.getByRole('button', { name: 'Keep separate' }).click();
	await expect(main(page).getByRole('status')).toContainText('You won’t be asked again.');

	// Someone who writes a post has it looked for once, and not again each time the bell looks.
	let asked = 0;
	page.on('request', (one) => (asked += Number(one.url().endsWith('/post/same'))));
	await open(page, '/post?kind=problem&title=My+quokka+hums+at+dawn');
	await expect.poll(() => asked).toBe(1);
	for (let turn = 0; turn < 2; turn++) {
		await page.waitForTimeout(1200);
		await lookForNews(page);
	}
	await page.waitForTimeout(1200);
	expect(asked).toBe(1);

	await open(page, '/settings');
	await main(page).getByRole('button', { name: 'Disconnect AI' }).click();
	await main(page).getByRole('button', { name: 'Yes, disconnect' }).click();
	await expect(main(page)).toContainText('The AI is disconnected.');
	await expect(title).toHaveCount(0);
});
