import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import type { Status } from '../../src/lib/board.ts';
import type { Brought, BroughtArticle, BroughtComment, BroughtPost } from '../../src/lib/import.ts';
import {
	readArticleText,
	readIssue,
	readMoved,
	readText,
	shorten,
	statusOf,
	withoutMail
} from '../../src/lib/server/import/texts.ts';

// Reads the two boards before the hub, and writes the folder that a founder gives to the page
// /settings/import (docs/SPEC.md, section 12):
//
//     node scripts/import/read-boards.ts <folder>
//
// It only reads: nothing changes there. It needs `gh`, signed in, for GitHub. No name is written in the
// folder, but it has what people wrote: it never goes in the repository. Run again, it keeps the
// pictures it already has.

const FIDER = 'https://feedback.aurora-viewer.org';
const PROJECT = 'Aurora-Viewer/Aurora-Viewer';
const BOARD = 'Aurora Team Planning';
const BLOG = 'Aurora-Viewer/Aurora-Viewer-Blog';

/** What the forms of the hub shrink a picture to. */
const LARGEST_SIDE = 2560;
/** A film or a file that is larger stays where it is. */
const HEAVIEST = 25_000_000;

const folder = process.argv[2];
if (!folder) {
	console.error('Which folder? node scripts/import/read-boards.ts <folder>');
	process.exit(1);
}
const pictures = join(folder, 'pictures');
await mkdir(pictures, { recursive: true });

const run = promisify(execFile);
const notes: string[] = [];
const note = (text: string) => void notes.push(text);

/** A few at a time: these boards have other people to answer. */
async function each<Item, Read>(
	items: Item[],
	read: (item: Item) => Promise<Read>,
	most = 6
): Promise<Read[]> {
	const done: Read[] = [];
	const left = items.entries();
	await Promise.all(
		Array.from({ length: most }, async () => {
			for (const [turn, item] of left) done[turn] = await read(item);
		})
	);
	return done;
}

async function again<Read>(ask: () => Promise<Read>): Promise<Read> {
	for (let turn = 1; ; turn++) {
		try {
			return await ask();
		} catch (reason) {
			if (turn === 4) throw reason;
			await new Promise((over) => setTimeout(over, turn * 2000));
		}
	}
}

/* The pictures. */

let kept = new Set(await readdir(pictures));
const used = new Set<string>();

const shrink = (bytes: Uint8Array) =>
	sharp(bytes)
		.rotate()
		.resize(LARGEST_SIDE, LARGEST_SIDE, { fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 88 })
		.toBuffer();

/** Keeps a picture under this name. Something else gets its address back, to be a link in the text. */
async function keepPicture(
	address: string,
	name: string
): Promise<{ file: string } | { link: string }> {
	const file = `${name}.webp`;
	const from = address.replace(/^fider-image:/, `${FIDER}/static/images/`);
	if (kept.has(file)) {
		used.add(file);
		return { file };
	}
	if (!/^https:\/\//.test(from)) return { link: from };
	try {
		return await again(async () => {
			const answer = await fetch(from, { signal: AbortSignal.timeout(60_000) });
			const type = answer.headers.get('content-type') ?? '';
			if (!answer.ok || !type.startsWith('image/')) {
				await answer.body?.cancel();
				if (answer.status >= 500) throw new Error(`${from}: ${String(answer.status)}`);
				if (!answer.ok) note(`${name}: no picture any more (${String(answer.status)})`);
				return { link: from };
			}
			const bytes = new Uint8Array(await answer.arrayBuffer());
			if (bytes.length > HEAVIEST) return { link: from };
			await writeFile(join(pictures, file), await shrink(bytes));
			used.add(file);
			return { file };
		});
	} catch (reason) {
		note(`${name}: ${reason instanceof Error ? reason.message : 'the picture was not read'}`);
		return { link: from };
	}
}

/** The files of the pictures of a text. What is no picture becomes a link at its end. */
async function keepAll(addresses: string[], name: string) {
	const files: string[] = [];
	const links: string[] = [];
	for (const [turn, address] of addresses.entries()) {
		const one = await keepPicture(address, `${name}-${String(turn + 1)}`);
		if ('file' in one) files.push(one.file);
		else if (/^https:\/\//.test(one.link)) links.push(one.link);
	}
	return { files, links: links.map((link) => `\n\n${link}`).join('') };
}

/* Fider. */

interface Writer {
	name: string;
	role: string;
}
interface FiderPost {
	number: number;
	title: string;
	description: string;
	createdAt: string;
	user: Writer;
	votesCount: number;
	commentsCount: number;
	status: string;
	response: { text: string; respondedAt: string } | null;
	isApproved: boolean;
}
interface FiderComment {
	id: number;
	content: string;
	createdAt: string;
	user: Writer;
	isApproved?: boolean;
}

/** The number of a GitHub account, when it is still there. */
async function accountOf(login: string): Promise<{ account?: number }> {
	try {
		const { stdout } = await run('gh', ['api', `users/${login}`, '--jq', '.id']);
		return { account: Number(stdout) };
	} catch {
		note(`one account of GitHub is not there any more`);
		return {};
	}
}

const askFider = <Read>(path: string): Promise<Read> =>
	again(async () => {
		const answer = await fetch(`${FIDER}/api/v1${path}`, { signal: AbortSignal.timeout(60_000) });
		if (!answer.ok) throw new Error(`Fider answered ${String(answer.status)} to ${path}`);
		return (await answer.json()) as Read;
	});

const FIDER_STATUS: Record<string, Status> = {
	open: 'new',
	planned: 'planned',
	started: 'working',
	completed: 'released',
	declined: 'declined'
};

const isOfTeam = (writer: Writer) => writer.role !== 'visitor';

async function readFider(): Promise<BroughtPost[]> {
	const lists = await each(['recent', 'planned', 'started', 'completed', 'declined'], (view) =>
		askFider<FiderPost[]>(`/posts?limit=5000&view=${view}`)
	);
	const found = [...new Map(lists.flat().map((one) => [one.number, one])).values()];
	console.log(`Fider: ${String(found.length)} posts`);
	const read = await each(found, async (one): Promise<BroughtPost | undefined> => {
		const status = FIDER_STATUS[one.status];
		if (!status || !one.isApproved) {
			note(`fider ${String(one.number)}: left out, ${one.status}`);
			return undefined;
		}
		const comments =
			one.commentsCount > 0
				? await askFider<FiderComment[]>(`/posts/${String(one.number)}/comments`)
				: [];
		const names = [one.user, ...comments.map((comment) => comment.user)].map((who) => who.name);
		const name = `fider-${String(one.number)}`;
		const moved = readMoved(one.description);
		const { text, pictures: addresses } = readText(moved.text, { names });
		const mine = await keepAll(addresses, name);
		const said = readText(one.response?.text ?? '', { names }).text;
		return {
			source: 'fider',
			number: one.number,
			// It was the place for ideas: problems went to GitHub.
			kind: 'idea',
			status,
			title: one.title.trim(),
			body: shorten(text, `${FIDER}/posts/${String(one.number)}`) + mine.links,
			at: one.createdAt,
			votes: one.votesCount,
			team: isOfTeam(one.user) && !moved.login,
			...(moved.login && (await accountOf(moved.login))),
			...(status !== 'new' &&
				one.response && {
					said: {
						text: said || (status === 'declined' ? 'Declined on the former board of ideas.' : ''),
						at: one.response.respondedAt
					}
				}),
			pictures: mine.files,
			comments: await each(
				comments.filter((comment) => comment.isApproved !== false),
				async (comment): Promise<BroughtComment> => {
					const its = readText(comment.content, { names });
					const kept = await keepAll(its.pictures, `${name}-c${String(comment.id)}`);
					return {
						number: comment.id,
						at: comment.createdAt,
						body: its.text + kept.links,
						team: isOfTeam(comment.user),
						pictures: kept.files
					};
				},
				1
			)
		};
	});
	return read.filter((one) => one !== undefined);
}

/* GitHub. */

interface Account {
	__typename: string;
	login: string;
	databaseId?: number;
}
interface IssueComment {
	databaseId: number;
	createdAt: string;
	authorAssociation: string;
	body: string;
	isMinimized: boolean;
	author: Account | null;
}
interface Issue {
	number: number;
	title: string;
	body: string;
	createdAt: string;
	authorAssociation: string;
	author: Account | null;
	issueType: { name: string } | null;
	projectItems: {
		nodes: { project: { title: string }; fieldValueByName: { name?: string } | null }[];
	};
	assignees: { totalCount: number };
	closedByPullRequestsReferences: { nodes: { state: string }[] };
	comments: { totalCount: number; nodes: IssueComment[] };
	/** Who was called with an "@" in it. */
	timelineItems: { nodes: { actor?: { login: string } | null }[] };
}

const COMMENT =
	'databaseId createdAt authorAssociation body isMinimized author { __typename login ... on User { databaseId } }';
const ISSUES = `query($after: String) { repository(owner: "${PROJECT.split('/')[0] ?? ''}", name: "${PROJECT.split('/')[1] ?? ''}") {
	issues(states: OPEN, first: 25, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) {
		pageInfo { hasNextPage endCursor }
		nodes {
			number title body createdAt authorAssociation
			author { __typename login ... on User { databaseId } }
			issueType { name }
			projectItems(first: 5) { nodes { project { title }
				fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } } } }
			assignees { totalCount }
			closedByPullRequestsReferences(first: 20) { nodes { state } }
			comments(first: 100) { totalCount nodes { ${COMMENT} } }
			timelineItems(first: 100, itemTypes: MENTIONED_EVENT) {
				nodes { ... on MentionedEvent { actor { login } } } }
		}
	}
} }`;

async function askGitHub(after: string | undefined) {
	const given = [
		'api',
		'graphql',
		'-f',
		`query=${ISSUES}`,
		...(after ? ['-f', `after=${after}`] : [])
	];
	const { stdout } = await again(() => run('gh', given, { maxBuffer: 100_000_000 }));
	const { data } = JSON.parse(stdout) as {
		data: {
			repository: {
				issues: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: Issue[] };
			};
		};
	};
	return data.repository.issues;
}

const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];

/** What the hub makes no post of: the reports of a crash, and the work of the team itself. */
function isLeftOut(one: Issue): string | undefined {
	if (one.body.includes('<!-- aurora-crash v1 -->')) return 'crash report';
	if (one.issueType?.name === 'Epic' || one.issueType?.name === 'Task') return one.issueType.name;
	return undefined;
}

const isIdea = (one: Issue) =>
	one.issueType ? one.issueType.name === 'Feature' : /^#{2,3} What you would like/im.test(one.body);

async function readGitHub(): Promise<BroughtPost[]> {
	const found: Issue[] = [];
	for (let after: string | undefined, more = true; more;) {
		const { pageInfo, nodes } = await askGitHub(after);
		found.push(...nodes);
		after = pageInfo.endCursor;
		more = pageInfo.hasNextPage;
	}
	const left = new Map<string, number>();
	const ours = found.filter((one) => {
		const why = isLeftOut(one);
		if (why) left.set(why, (left.get(why) ?? 0) + 1);
		return !why;
	});
	console.log(
		`GitHub: ${String(found.length)} open issues, ${String(ours.length)} posts;`,
		'left out:',
		[...left].map(([why, how]) => `${String(how)} ${why}`).join(', ')
	);
	const called = new Set(
		found
			.flatMap((one) => [
				one.author,
				...one.comments.nodes.map(({ author }) => author),
				...one.timelineItems.nodes.map(({ actor }) => actor)
			])
			.flatMap((who) => (who ? [who.login.toLowerCase()] : []))
	);
	return each(ours, async (one): Promise<BroughtPost> => {
		const { nodes, totalCount } = one.comments;
		if (totalCount > nodes.length)
			note(`github ${String(one.number)}: only the first 100 comments`);
		const names = [one, ...nodes].flatMap(({ author }) => (author ? [author.login] : []));
		const around = { project: PROJECT, names: [...new Set(names)], called };
		const there = `https://github.com/${PROJECT}/issues/${String(one.number)}`;
		const name = `github-${String(one.number)}`;
		const { pictures: addresses, ...said } = readIssue(one.body, isIdea(one), around);
		const mine = await keepAll(addresses, name);
		const column = one.projectItems.nodes.find((item) => item.project.title === BOARD);
		// As the hub says of an issue that it follows: src/lib/server/github/follow.ts.
		const isBegun =
			one.assignees.totalCount > 0 ||
			one.closedByPullRequestsReferences.nodes.some(({ state }) => state === 'OPEN');
		const by = (author: Account | null) =>
			author?.databaseId === undefined ? {} : { account: author.databaseId };
		return {
			source: 'github',
			number: one.number,
			kind: isIdea(one) ? 'idea' : 'problem',
			status: isBegun ? 'working' : statusOf(column?.fieldValueByName?.name),
			title: one.title.trim(),
			...said,
			body: shorten(said.body, there) + mine.links,
			...(said.steps && { steps: shorten(said.steps, there) }),
			at: one.createdAt,
			// Whoever writes a post votes for it.
			votes: 1,
			team: TEAM.includes(one.authorAssociation),
			...by(one.author),
			pictures: mine.files,
			comments: await each(
				nodes.filter((comment) => !comment.isMinimized && comment.author?.__typename !== 'Bot'),
				async (comment): Promise<BroughtComment> => {
					const its = readText(withoutMail(comment.body), around);
					const kept = await keepAll(its.pictures, `${name}-c${String(comment.databaseId)}`);
					return {
						number: comment.databaseId,
						at: comment.createdAt,
						body:
							shorten(its.text, `${there}#issuecomment-${String(comment.databaseId)}`) + kept.links,
						team: TEAM.includes(comment.authorAssociation),
						...by(comment.author),
						pictures: kept.files
					};
				},
				1
			)
		};
	});
}

/* The blog of the former site, in a repository of its own. */

interface Article {
	title: string;
	summary?: string;
	body: string;
	title_fr?: string;
	summary_fr?: string;
	body_fr?: string;
	date: string;
	published: boolean;
	cover?: string;
}

/** What it says at its end is a setting on the hub. */
const FREE = /<hr\s*\/?>\s*<p><em>Free to share\..*$/s;

async function readFromBlog(path: string): Promise<Buffer> {
	const given = [
		'api',
		`repos/${BLOG}/contents/${path}`,
		'-H',
		'Accept: application/vnd.github.raw'
	];
	const { stdout } = await again(() =>
		run('gh', given, { maxBuffer: 100_000_000, encoding: 'buffer' })
	);
	return stdout;
}

async function readBlog(): Promise<BroughtArticle[]> {
	const { stdout } = await run('gh', ['api', `repos/${BLOG}/contents/posts`, '--jq', '.[].name']);
	const names = stdout.split('\n').filter((name) => name.endsWith('.json'));
	const read = await each(names, async (name): Promise<BroughtArticle | undefined> => {
		const one = JSON.parse((await readFromBlog(`posts/${name}`)).toString()) as Article;
		if (!one.published) return undefined;
		const slug = name.replace(/\.json$/, '');
		const files = new Map<string, string>();
		const fileOf = (address: string) => {
			const stem = address.replace(/^.*\//, '').replace(/\.\w+$/, '');
			const file = `blog-${stem.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.webp`;
			files.set(address, file);
			return file;
		};
		const texts: BroughtArticle['texts'] = [
			{
				language: 'en',
				title: one.title,
				summary: one.summary ?? '',
				body: readArticleText(one.body.replace(FREE, ''), fileOf)
			}
		];
		if (one.title_fr && one.body_fr) {
			texts.push({
				language: 'fr',
				title: one.title_fr,
				summary: one.summary_fr ?? '',
				body: readArticleText(one.body_fr.replace(FREE, ''), fileOf)
			});
		}
		const inTexts = [...new Set(files.values())];
		const cover = one.cover ? fileOf(one.cover) : undefined;
		for (const [address, file] of files) {
			used.add(file);
			if (!kept.has(file))
				await writeFile(join(pictures, file), await shrink(await readFromBlog(address.slice(1))));
		}
		return {
			slug,
			kind: 'blog',
			at: `${one.date}T12:00:00Z`,
			free: FREE.test(one.body),
			...(cover && { cover: { file: cover, says: one.title } }),
			texts,
			pictures: inTexts
		};
	});
	return read.filter((one) => one !== undefined);
}

/* The folder. */

const [fider, github, articles] = await Promise.all([readFider(), readGitHub(), readBlog()]);
const posts = [...fider, ...github].sort((a, b) => a.at.localeCompare(b.at));
for (const one of posts) {
	const empty = one.comments.filter((comment) => !comment.body && comment.pictures.length === 0);
	one.comments = one.comments.filter((comment) => !empty.includes(comment));
	// A form of e-mail that nobody saw yet: it has names, and must be looked at before the import.
	if (one.comments.some(({ body }) => /\*{3}@|reply to this email directly/i.test(body)))
		note(`${one.source} ${String(one.number)}: STILL HAS PART OF AN E-MAIL`);
}
const brought: Brought = { project: PROJECT, posts, articles };
await writeFile(join(folder, 'posts.json'), JSON.stringify(brought));

// What a former run left, and no text has any more.
kept = new Set(await readdir(pictures));
for (const file of kept) if (!used.has(file)) await rm(join(pictures, file));

const size = (await readFile(join(folder, 'posts.json'))).length;
console.log(
	`Written in ${folder}: ${String(posts.length)} posts,`,
	`${String(posts.reduce((all, one) => all + one.comments.length, 0))} comments,`,
	`${String(used.size)} pictures, ${String(articles.length)} articles, ${String(Math.round(size / 1000))} kB of texts.`
);
for (const line of notes) console.log(`- ${line}`);
