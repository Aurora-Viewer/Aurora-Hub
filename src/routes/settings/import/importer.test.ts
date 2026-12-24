import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BroughtArticle, BroughtPost } from '#lib/import.ts';
import { POSTS_IN_A_PART, type Arrived } from '#lib/importing.ts';
import { aComment, anArticle, aPost, PROJECT } from '#lib/server/import/testing.ts';
import { countHere } from './folder.ts';
import { Importer } from './importer.svelte.ts';

// The page of the import without a browser: which requests leave, and what it does with each answer.

const addresses = {
	posts: '/posts',
	article: '/article',
	picture: (at: Record<string, string>) => `/picture?${String(new URLSearchParams(at))}`
};

/** Each request, as the hub gets it. */
let asked: { address: string; body: unknown }[];
/** What the hub does with a request, instead of taking it. */
let instead: (address: string, turn: number) => Response | Promise<Response> | undefined;
/** The pictures that a hub of the tests has. */
let there: Set<string>;
let onclosed: () => void;

const answer = (what: unknown, status = 200) => Response.json(what, { status });

function takePosts(posts: BroughtPost[]): Arrived[] {
	return posts.map(({ source, number, pictures, comments }) => ({
		is: 'new',
		lacks: [
			...pictures.map((_, place) => ({ place })),
			...comments.flatMap((one) => one.pictures.map((_, place) => ({ comment: one.number, place })))
		].filter(
			({ place, ...of }) =>
				!there.has([source, number, 'comment' in of ? of.comment : '', place].join(' '))
		)
	}));
}

beforeEach(() => {
	asked = [];
	there = new Set();
	instead = () => undefined;
	onclosed = vi.fn();
	vi.stubGlobal('fetch', async (address: string, { body }: { body?: unknown }) => {
		const sent = typeof body === 'string' ? (JSON.parse(body) as unknown) : body;
		asked.push({ address, body: sent });
		const other = await instead(address, asked.length);
		if (other) return other;
		if (address === '/posts') return answer(takePosts((sent as { posts: BroughtPost[] }).posts));
		if (address === '/article') {
			const { cover, pictures } = sent as BroughtArticle;
			const lacks = pictures.map((file) => ({ file, cover: file === cover?.file }));
			return answer({ is: 'new', lacks });
		}
		const at = new URL(address, 'https://hub.example').searchParams;
		there.add(['source', 'number', 'comment', 'place'].map((name) => at.get(name) ?? '').join(' '));
		return answer({ came: 'added' }, 201);
	});
});
afterEach(() => {
	vi.unstubAllGlobals();
});

/** A file as the browser gives it, once someone chose a folder. */
function file(path: string, text = 'x'): File {
	const made = new File([text], path.split('/').at(-1) ?? '');
	Object.defineProperty(made, 'webkitRelativePath', { value: path });
	return made;
}
const folder = (
	posts: unknown[],
	{ articles = [], pictures = [] }: { articles?: BroughtArticle[]; pictures?: string[] } = {}
) => [
	file('folder/posts.json', JSON.stringify({ project: PROJECT, posts, articles })),
	...pictures.map((name) => file(`folder/pictures/${name}`, name))
];
async function choose(files: File[], tries = [0, 0]): Promise<Importer> {
	const made = new Importer(addresses, onclosed, tries);
	await made.choose(files);
	return made;
}
const some = (count: number, more: Partial<BroughtPost> = {}) =>
	Array.from({ length: count }, () => aPost(more));
const to = (address: string) => asked.filter((one) => one.address.startsWith(address));

describe('the folder', () => {
	it('is read here, and nothing leaves before one says so', async () => {
		const one = aPost({ pictures: ['a.webp'], comments: [aComment({ pictures: ['b.webp'] })] });
		const importer = await choose(folder([one, aPost(), 'odd'], { articles: [anArticle()] }));
		expect(importer.is).toBe('ready');
		expect(importer.folder).toMatchObject({ project: PROJECT, comments: 1, pictures: 4 });
		expect(importer.folder?.posts).toHaveLength(2);
		expect(importer.failed).toEqual([{ why: 'unreadable' }]);
		expect(asked).toEqual([]);
	});

	it('is another one without posts.json, or with one that is something else', async () => {
		expect(await choose([file('photos/a.webp')])).toMatchObject({ is: 'waiting', wrong: 'none' });
		const odd = [file('folder/posts.json', '{"posts":')];
		expect(await choose(odd)).toMatchObject({ is: 'waiting', wrong: 'unreadable' });
	});

	it('can be the one above it, and takes the pictures that are beside posts.json only', async () => {
		const files = [
			file('all/old/deep/posts.json', '{}'),
			file('all/folder/posts.json', JSON.stringify({ project: PROJECT, posts: [] })),
			file('all/folder/pictures/a.webp'),
			file('all/pictures/b.webp')
		];
		const importer = await choose(files);
		expect([...(importer.folder?.files.keys() ?? [])]).toEqual(['a.webp']);
	});

	it('says how many came before', () => {
		const [first, second] = [aPost(), aPost({ source: 'github' })];
		const here = { fider: [first.number, second.number], github: [] };
		expect(countHere([first, second], here)).toBe(1);
	});
});

describe('the import', () => {
	it('sends the posts in parts, then the articles, then the pictures one by one', async () => {
		const [shown, ...rest] = some(POSTS_IN_A_PART + 5);
		const theirs = aComment({ pictures: ['b.webp'] });
		const one = { ...shown!, pictures: ['a.webp'], comments: [theirs] };
		const pictures = ['a.webp', 'b.webp', 'blog-lamp.webp'];
		const article = anArticle();
		const importer = await choose(folder([one, ...rest], { articles: [article], pictures }));
		await importer.go();
		expect(importer).toMatchObject({
			is: 'done',
			part: 1,
			added: POSTS_IN_A_PART + 5,
			addedArticles: 1,
			addedPictures: 3,
			failed: []
		});
		const about = { source: one.source, number: String(one.number), place: '0' };
		expect(asked.map(({ address }) => address)).toEqual([
			'/posts',
			'/posts',
			'/article',
			addresses.picture(about),
			addresses.picture({ ...about, comment: String(theirs.number) }),
			addresses.picture({ article: article.slug, file: 'blog-lamp.webp', cover: 'no' })
		]);
		const files = to('/picture').map(({ body }) => (body as File).name);
		expect(files).toEqual(pictures);
	});

	it('tries again by itself, and says so meanwhile', async () => {
		const waits: boolean[] = [];
		const importer = await choose(folder(some(1)));
		instead = (_, turn) => {
			waits.push(importer.again);
			if (turn === 1) throw new TypeError('No network');
			return turn === 2 ? new Response('', { status: 502 }) : undefined;
		};
		await importer.go();
		expect(importer).toMatchObject({ is: 'done', added: 1, again: false });
		expect(waits).toEqual([false, true, true]);
	});

	it('stops when nothing answers any more, and goes on from there', async () => {
		const importer = await choose(folder(some(POSTS_IN_A_PART * 2)));
		instead = (_, turn) => {
			if (turn > 1) throw new TypeError('No network');
			return undefined;
		};
		await importer.go();
		expect(importer).toMatchObject({ is: 'silent', posts: POSTS_IN_A_PART, part: 0.5, failed: [] });
		instead = () => undefined;
		await importer.go();
		expect(importer).toMatchObject({ is: 'done', added: POSTS_IN_A_PART * 2 });
	});

	it('can be stopped, once what left is there', async () => {
		const importer = await choose(folder(some(POSTS_IN_A_PART * 2)));
		instead = () => {
			importer.stop();
			expect(importer.is).toBe('stopping');
			return undefined;
		};
		await importer.go();
		expect(importer).toMatchObject({ is: 'stopped', added: POSTS_IN_A_PART });
		instead = () => undefined;
		await importer.go();
		expect(importer).toMatchObject({ is: 'done', added: POSTS_IN_A_PART * 2 });
		expect(to('/posts')).toHaveLength(2);
	});

	it('of the same folder in another tab sends only the pictures that are missing', async () => {
		const files = folder([aPost({ pictures: ['a.webp', 'b.webp'] })], {
			pictures: ['a.webp', 'b.webp']
		});
		const first = await choose(files);
		instead = (_, turn) => {
			if (turn === 2) first.stop();
			return undefined;
		};
		await first.go();
		expect(first).toMatchObject({ is: 'stopped', addedPictures: 1 });
		const second = await choose(files);
		await second.go();
		expect(second).toMatchObject({ is: 'done', part: 1, addedPictures: 1 });
		expect(to('/picture')).toHaveLength(2);
	});

	it('starts again from the first post, once what came was removed', async () => {
		const pictures = ['a.webp', 'b.webp'];
		const importer = await choose(folder([aPost({ pictures }), 'odd'], { pictures }));
		instead = (_, turn) => {
			if (turn === 2) importer.stop();
			return undefined;
		};
		await importer.go();
		expect(importer).toMatchObject({ is: 'stopped', added: 1, addedPictures: 1 });
		there.clear();
		importer.restart();
		expect(importer).toMatchObject({ is: 'ready', part: 0, added: 0, addedPictures: 0 });
		expect(importer.failed).toEqual([{ why: 'unreadable' }]);
		await importer.go();
		expect(importer).toMatchObject({ is: 'done', added: 1, addedPictures: 2 });
	});

	it('stops when the hub opens, or when one is signed out', async () => {
		for (const status of [409, 403, 401]) {
			instead = () => new Response('', { status });
			const importer = await choose(folder(some(1)));
			await importer.go();
			expect(importer.is).toBe('stopped');
		}
		expect(onclosed).toHaveBeenCalledTimes(3);
	});
});

describe('what fails', () => {
	it('is said by its board and number, and the rest goes on', async () => {
		const [bad, lost, good] = [
			aPost(),
			aPost({ pictures: ['nowhere.webp', 'odd.webp', 'a.webp'] }),
			aPost()
		];
		const importer = await choose(folder([bad, lost, good], { pictures: ['odd.webp', 'a.webp'] }));
		instead = (address, turn) => {
			if (address.endsWith('place=1')) return answer({ came: 'no-picture' }, 422);
			if (turn > 1) return undefined;
			const [first, ...others] = takePosts([bad, lost, good]);
			return answer([{ ...first, is: 'refused', why: 'failed' }, ...others]);
		};
		await importer.go();
		expect(importer).toMatchObject({ is: 'done', part: 1, added: 2, addedPictures: 1 });
		const { source, number } = lost;
		expect(importer.failed).toEqual([
			{ source: bad.source, number: bad.number, why: 'failed' },
			{ source, number, picture: true, why: 'missing' },
			{ source, number, picture: true, why: 'no-picture' }
		]);
	});

	it('is one post, not its whole part', async () => {
		const [first, bad, last] = some(3);
		const importer = await choose(folder([first, bad, last]));
		instead = () => {
			const { posts } = asked.at(-1)?.body as { posts: BroughtPost[] };
			return posts.some(({ number }) => number === bad!.number)
				? new Response('', { status: 500 })
				: undefined;
		};
		await importer.go();
		expect(importer).toMatchObject({ is: 'done', added: 2 });
		expect(importer.failed).toEqual([{ source: 'fider', number: bad!.number, why: 'failed' }]);
	});

	it('is the hub itself when several do in a row: it stops there, and goes on later', async () => {
		const pictures = ['a.webp', 'b.webp', 'c.webp', 'd.webp'];
		const importer = await choose(folder([aPost({ pictures })], { pictures }));
		instead = (address) =>
			address.startsWith('/picture') ? new Response('', { status: 500 }) : undefined;
		await importer.go();
		expect(importer).toMatchObject({ is: 'silent', pictures: 2 });
		instead = () => undefined;
		await importer.go();
		expect(importer).toMatchObject({ is: 'done', addedPictures: 2 });
	});
});
