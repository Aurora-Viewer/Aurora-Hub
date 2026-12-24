import { isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendAddresses } from '#lib/address.ts';
import { HEAVIEST_PART, POSTS_IN_A_PART } from '#lib/importing.ts';
import { ROLES, rightsOf, type Role } from '#lib/roles.ts';
import type { Database } from '#lib/server/db/index.ts';
import { blogPost, post } from '#lib/server/db/schema.ts';
import { openForTests } from '#lib/server/db/testing.ts';
import { setPostHidden } from '#lib/server/hiding.ts';
import {
	anArticle,
	aPost,
	closeHub,
	drawPicture,
	newPerson,
	PROJECT
} from '#lib/server/import/testing.ts';
import { mergePosts } from '#lib/server/moderation.ts';

// The addresses that the page of the import sends to, as the browser calls them.

vi.mock('$app/paths', () => ({
	resolve: (path: string, params: Record<string, unknown> = {}) =>
		path.replace(/^\/?/, '/').replace(/\[(\w+)=\w+\]/g, (_, name: string) => String(params[name]))
}));

let db: Database;
let founder: Awaited<ReturnType<typeof newPerson>>;
const kept = globalThis as typeof globalThis & { auroraHubDatabase?: Promise<Database> };

const posts = await import('./posts/+server.ts');
const article = await import('./article/+server.ts');
const picture = await import('./picture/+server.ts');
const { load } = await import('./+page.server.ts');
const { load: from } = await import('../../from/[source=source]/[number=number]/+page.server.ts');

type Handler = (event: never) => unknown;

/** What a request becomes: its answer, or the error or the redirect that stopped it. */
async function call(
	run: Handler,
	{ role = 'founder', ...request }: { role?: Role | null } & RequestInit = {},
	path: string = sendAddresses.posts,
	params: object = {}
): Promise<{ status: number; answer?: unknown }> {
	const url = new URL(path, 'https://hub.example');
	const person = role && { ...founder, role, rights: rightsOf(role) };
	const event = { locals: { person }, request: new Request(url, request), url, params };
	try {
		const answer = await run(event as unknown as RequestEvent as never);
		if (!(answer instanceof Response)) return { status: 200, answer };
		return { status: answer.status, answer: await answer.json() };
	} catch (reason) {
		if (isHttpError(reason)) return { status: reason.status };
		if (isRedirect(reason)) return { status: reason.status, answer: reason.location };
		throw reason;
	}
}

const partOf = (all: unknown[]) => ({
	method: 'POST',
	body: JSON.stringify({ project: PROJECT, posts: all })
});

beforeAll(async () => {
	db = await openForTests();
	kept.auroraHubDatabase = Promise.resolve(db);
	founder = await newPerson(db, 'founder');
}, 60_000);
beforeEach(() => closeHub(db));
afterAll(() => {
	delete kept.auroraHubDatabase;
});

/** Each request, as a founder may send it. */
async function requests(): Promise<[string, Handler, RequestInit, string][]> {
	const body = Buffer.from(await drawPicture());
	const at = { source: 'fider', number: '1', place: '0' };
	return [
		['posts', posts.POST, partOf([aPost()]), sendAddresses.posts],
		[
			'an article',
			article.POST,
			{ method: 'POST', body: JSON.stringify(anArticle()) },
			sendAddresses.article
		],
		['a picture', picture.PUT, { method: 'PUT', body }, sendAddresses.picture(at)],
		['taking it all back', posts.DELETE, { method: 'DELETE' }, sendAddresses.posts]
	];
}

describe('who can', () => {
	it('is a founder only, for each request and for the page', async () => {
		const before = [await db.$count(post), await db.$count(blogPost)];
		for (const role of [...ROLES.filter((one) => one !== 'founder'), null]) {
			const refused = role ? 403 : 303;
			for (const [name, run, request, path] of await requests()) {
				const { status } = await call(run, { ...request, role }, path);
				expect([name, role, status]).toEqual([name, role, refused]);
			}
			expect((await call(load, { role })).status).toBe(refused);
		}
		expect([await db.$count(post), await db.$count(blogPost)]).toEqual(before);
	});

	it('is nobody on an open hub, and the page says so', async () => {
		await closeHub(db, false);
		const before = [await db.$count(post), await db.$count(blogPost)];
		for (const [name, run, request, path] of await requests()) {
			expect([name, (await call(run, request, path)).status]).toEqual([name, 409]);
		}
		expect([await db.$count(post), await db.$count(blogPost)]).toEqual(before);
		expect((await call(load)).answer).toMatchObject({ closed: false });
	});
});

describe('while the hub is in maintenance', () => {
	it('a part comes, and the page then knows what is here', async () => {
		const [one, bad] = [aPost(), aPost({ status: 'declined' })];
		expect(await call(posts.POST, partOf([one, bad]))).toEqual({
			status: 200,
			answer: [
				{ is: 'new', lacks: [] },
				{ is: 'refused', why: 'no-reason' }
			]
		});
		const { answer } = await call(load);
		expect(answer).toMatchObject({ closed: true, project: undefined });
		expect((answer as { here: { fider: number[] } }).here.fider).toContain(one.number);
		expect((await call(posts.DELETE, { method: 'DELETE' })).answer).toMatchObject({ left: 0 });
	});

	it('what is not a part is refused', async () => {
		const status = async (body: string) =>
			(await call(posts.POST, { method: 'POST', body })).status;
		expect(await status('{')).toBe(400);
		expect(await status('null')).toBe(400);
		expect(await status(JSON.stringify({ project: 'x', posts: [] }))).toBe(400);
		expect(await status(JSON.stringify({ project: PROJECT, posts: {} }))).toBe(400);
		const many = Array.from({ length: POSTS_IN_A_PART + 1 }, () => aPost());
		expect((await call(posts.POST, partOf(many))).status).toBe(400);
		expect(await status('x'.repeat(HEAVIEST_PART + 1))).toBe(413);
	});

	it('an article and its picture come', async () => {
		const one = anArticle();
		const { answer } = await call(
			article.POST,
			{ method: 'POST', body: JSON.stringify(one) },
			sendAddresses.article
		);
		expect(answer).toMatchObject({ is: 'new' });
		const body = Buffer.from(await drawPicture());
		const send = (at: Record<string, string>, what: Buffer = body) =>
			call(picture.PUT, { method: 'PUT', body: what as never }, sendAddresses.picture(at));
		const cover = { article: one.slug, file: 'blog-cover.webp', cover: 'yes' };
		expect(await send(cover, Buffer.from('no'))).toEqual({
			status: 422,
			answer: { came: 'no-picture' }
		});
		expect(await send(cover)).toEqual({ status: 201, answer: { came: 'added' } });
		expect(await send(cover)).toEqual({ status: 200, answer: { came: 'there' } });
		expect(await send({ ...cover, article: 'another' })).toMatchObject({ status: 404 });
		expect(await send({ source: 'fider' })).toEqual({ status: 400 });
	});
});

describe('an old address', () => {
	const open = (source: string, number: number, role: Role | null = null) =>
		call(from, { role }, `/from/${source}/${String(number)}`, { source, number });
	const find = async (number: number) => {
		const [found] = await db
			.select({ id: post.id })
			.from(post)
			.where(and(eq(post.source, 'fider'), eq(post.sourceNumber, number)));
		return found!.id;
	};

	it('leads to the post, for everyone and on an open hub', async () => {
		const [idea, problem] = [aPost(), aPost({ kind: 'problem' })];
		await call(posts.POST, partOf([idea, problem]));
		await closeHub(db, false);
		expect(await open('fider', idea.number)).toEqual({
			status: 302,
			answer: `/ideas/${String(await find(idea.number))}`
		});
		expect(await open('fider', problem.number)).toEqual({
			status: 302,
			answer: `/problems/${String(await find(problem.number))}`
		});
	});

	it('leads to the post it was merged into, however many times', async () => {
		const [first, second, last] = [aPost(), aPost(), aPost()];
		await call(posts.POST, partOf([first, second, last]));
		const ids = await Promise.all([first, second, last].map(({ number }) => find(number)));
		await mergePosts(db, founder, ids[0]!, ids[1]!);
		await mergePosts(db, founder, ids[1]!, ids[2]!);
		const answer = `/ideas/${String(ids[2])}`;
		expect(await open('fider', first.number)).toEqual({ status: 302, answer });
		// A moderator hid that one: nobody learns that it is there.
		await setPostHidden(db, founder, 'ideas', ids[2]!, true);
		expect(await open('fider', first.number)).toEqual({ status: 404 });
	});

	it('leads nowhere when nothing came, or when it is hidden', async () => {
		const one = aPost();
		await call(posts.POST, partOf([one]));
		expect(await open('github', one.number)).toEqual({ status: 404 });
		await setPostHidden(db, founder, 'ideas', await find(one.number), true);
		expect(await open('fider', one.number)).toEqual({ status: 404 });
		expect(await open('fider', one.number, 'founder')).toEqual({ status: 404 });
	});
});
