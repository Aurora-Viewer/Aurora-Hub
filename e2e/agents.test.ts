import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { isPhone, isReadable, nameFor, open, signIn, askCode, CODE } from './open.ts';

// AI agents: their owner makes a token on the page, and the agent uses it from elsewhere, without any
// cookie. `request` is that agent.

const main = (page: Page) => page.getByRole('main');
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true });
const mine = (page: Page) => main(page).getByRole('region', { name: 'Your agents' });

/** Makes a token on the page, and reads it where it is shown, once. */
async function connect(page: Page, name: string, writes = false) {
	await main(page).getByLabel('What do you call it?').fill(name);
	if (writes) await main(page).getByText('Read and write', { exact: true }).first().click();
	await button(page, 'Create its token').click();
	await expect(main(page).getByRole('heading', { level: 2 }).first()).toHaveText(
		`“${name}” can come in`
	);
	const command = (await main(page).locator('code').first().textContent()) ?? '';
	expect(command).toContain('claude mcp add --transport http aurora-hub http://localhost:');
	return /Bearer (ahub_[\w-]+)"/.exec(command)?.[1] ?? '';
}

const from = (token: string) => ({ authorization: `Bearer ${token}` });

let count = 0;
/** One message of an agent that speaks MCP. */
async function tell(request: APIRequestContext, token: string, method: string, params: object) {
	count += 1;
	const answer = await request.post('/mcp', {
		headers: { ...from(token), accept: 'application/json, text/event-stream' },
		data: { jsonrpc: '2.0', id: count, method, params }
	});
	expect(answer.status()).toBe(200);
	return ((await answer.json()) as { result: Record<string, unknown> }).result;
}

test('a developer lets an agent in', async ({ page, request }) => {
	await signIn(page, nameFor(page, 'developer.agent'));
	await open(page, '/profile/settings');
	await main(page).getByRole('link', { name: 'Set it up' }).click();
	await expect(page).toHaveURL('/agents');
	await expect(mine(page)).toContainText('None yet.');
	await isReadable(page, 'the agents of nobody');

	await button(page, 'Create its token').click();
	await expect(main(page).getByRole('alert')).toHaveText('Give it a name first.');
	await expect(main(page).getByLabel('What do you call it?')).toBeFocused();
	const token = await connect(page, 'Claude at home', true);
	await isReadable(page, 'a token that was just made');
	await main(page).getByText('Another agent', { exact: true }).click();
	await expect(main(page).getByText(`Bearer ${token}`, { exact: true })).toBeVisible();
	await expect(main(page).getByText(/^claude mcp add/)).toBeHidden();
	await expect(mine(page)).toContainText('Read and write');
	await expect(mine(page)).toContainText('not used yet');

	// It says hello and sees its tools.
	const hello = await tell(request, token, 'initialize', { protocolVersion: '2025-06-18' });
	expect(hello).toMatchObject({
		protocolVersion: '2025-06-18',
		serverInfo: { name: 'aurora-hub' }
	});
	const { tools } = (await tell(request, token, 'tools/list', {})) as { tools: { name: string }[] };
	expect(tools.map((one) => one.name)).toContain('create_task');

	// The token is not shown a second time.
	await open(page, '/agents');
	await expect(mine(page)).toContainText('used just now');
	expect(await page.content()).not.toContain(token);
	await open(page, '/profile/settings');
	await expect(main(page).getByRole('link', { name: '1 connected' })).toBeVisible();
});

test('what an agent writes has its name', async ({ page, request }) => {
	const screen = isPhone(page) ? 'phone' : 'desktop';
	await signIn(page, nameFor(page, 'developer.writes'));
	await open(page, '/agents');
	const token = await connect(page, 'Claude at home', true);
	const made = await tell(request, token, 'tools/call', {
		name: 'create_task',
		arguments: { title: `Written by an agent on a ${screen}`, text: 'With **its** words.' }
	});
	const { task } = made.structuredContent as { task: number };
	await tell(request, token, 'tools/call', {
		name: 'comment_on_task',
		arguments: { task, text: 'I looked into it.' }
	});

	await open(page, `/tasks/${String(task)}`);
	await expect(main(page)).toContainText('I looked into it.');
	await expect(main(page).getByText('· via Claude at home')).toBeVisible();
	await expect(main(page).getByText(/\(via Claude at home\) wrote the task/)).toBeVisible();
	await isReadable(page, 'a task written by an agent');
});

test('an agent takes a task for its owner, who can take that back', async ({ page, request }) => {
	const screen = isPhone(page) ? 'phone' : 'desktop';
	const name = nameFor(page, 'manager.takes');
	await signIn(page, name);
	await open(page, '/agents');
	const token = await connect(page, 'Claude at home', true);
	const use = async (tool: string, given: object) => {
		const made = await tell(request, token, 'tools/call', { name: tool, arguments: given });
		return made.structuredContent as { task: number; column: string };
	};
	const { task } = await use('create_task', { title: `Taken by an agent on a ${screen}` });
	expect(await use('take_task', { task })).toMatchObject({ done: 'taken', column: 'doing' });

	await open(page, `/tasks/${String(task)}`);
	await expect(main(page).getByText(`${name} (via Claude at home) took it`)).toBeVisible();
	const column = main(page).getByRole('combobox', { name: 'Column' });
	await expect(column).toHaveValue('doing');
	await isReadable(page, 'a task taken by an agent');
	await button(page, 'Undo').click();
	await expect(column).toHaveValue('backlog');
	await expect(main(page).getByText('took it')).toBeHidden();

	await use('take_task', { task });
	expect(await use('let_go_task', { task })).toMatchObject({ done: 'let go', column: 'doing' });
	await open(page, `/tasks/${String(task)}`);
	await expect(main(page).getByText(`${name} (via Claude at home) let it go`)).toBeVisible();
});

test('an agent of a resident only reads, until it is stopped', async ({ page, request }) => {
	await signIn(page, nameFor(page, 'ada.agent'));
	await open(page, '/agents');
	await expect(main(page)).toContainText('It can only read.');
	await expect(main(page).getByText('Read and write', { exact: true })).toHaveCount(0);
	const token = await connect(page, 'My script');
	const headers = from(token);

	const found = await request.get('/api/v1/posts?text=inventory&rows=2', { headers });
	expect(found.status()).toBe(200);
	expect(found.headers()['access-control-allow-origin']).toBeUndefined();
	const { posts } = (await found.json()) as { posts: { number: number }[] };
	expect(posts.length).toBeGreaterThan(0);
	const data = { text: 'Hello' };
	const address = `/api/v1/posts/${String(posts[0]?.number)}/comments`;
	const refused = await request.post(address, { headers, data });
	expect(refused.status()).toBe(403);
	expect(await refused.json()).toEqual({
		error: 'This token only reads. Its owner can make one that writes.'
	});
	expect((await request.get('/api/v1/nothing', { headers })).status()).toBe(404);
	expect((await request.delete('/api/v1/posts', { headers })).status()).toBe(405);

	// Only a token opens it: not the cookie of a browser, nor the page of another site.
	expect((await page.request.get('/api/v1/posts')).status()).toBe(401);
	const none = await page.request.post('/mcp', { data: { jsonrpc: '2.0', id: 1, method: 'ping' } });
	expect(none.status()).toBe(401);
	expect(none.headers()['www-authenticate']).toContain('Bearer');
	const elsewhere = { ...headers, origin: 'https://elsewhere.example' };
	expect((await request.get('/api/v1/posts', { headers: elsewhere })).status()).toBe(403);
	expect((await request.get('/mcp', { headers })).status()).toBe(405);

	// Stopped, it is out at once. It can come back.
	await button(page, 'Stop').click();
	await expect(main(page).getByRole('status').filter({ hasText: 'any more' })).toHaveText(
		/“My script” can’t come in any more\./
	);
	await expect(button(page, 'Undo')).toBeFocused();
	expect((await request.get('/api/v1/posts', { headers })).status()).toBe(401);
	await button(page, 'Undo').click();
	await expect(mine(page)).toContainText('“My script” can come in again.');
	expect((await request.get('/api/v1/posts', { headers })).status()).toBe(200);
});

test('what agents can do is listed, for people and for programs', async ({ page, request }) => {
	await open(page, '/agents/tools');
	await main(page).getByText('Search problems and ideas').click();
	await expect(main(page).getByText('GET /api/v1/posts', { exact: true })).toBeVisible();
	await isReadable(page, 'the list of tools');
	const answer = await request.get('/api/v1');
	expect(answer.status()).toBe(200);
	const api = (await answer.json()) as { openapi: string; paths: Record<string, unknown> };
	expect(api.openapi).toBe('3.1.0');
	expect(Object.keys(api.paths)).toContain('/posts/{post}');
	expect((await page.goto('/agents'))?.url()).toContain('/sign-in');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('an agent is connected and stopped', async ({ page, request }) => {
		await page.goto('/sign-in');
		await askCode(page, nameFor(page, 'plain.agent'));
		await page.getByLabel('Your 6-digit code').fill(CODE);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await page.waitForURL('/problems');
		await page.goto('/agents');
		const token = await connect(page, 'Plain');
		expect((await request.get('/api/v1/me', { headers: from(token) })).status()).toBe(200);
		await main(page).getByText('A script', { exact: true }).click();
		await expect(main(page).getByText(/^curl -H/)).toBeVisible();
		await button(page, 'Stop').click();
		await expect(mine(page)).toContainText('“Plain” can’t come in any more.');
		expect((await request.get('/api/v1/me', { headers: from(token) })).status()).toBe(401);
	});
});
