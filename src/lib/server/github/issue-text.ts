import { boardOf, type Kind } from '../../board.ts';
import { readWritten, type Block, type Inline } from '../../writing/written.ts';
import type { Texts } from '../ai/english.ts';

// A post, a task or an epic as an issue of GitHub. What people wrote is put there again sign by sign: on GitHub, HTML
// would have a meaning, and a name after "@" would call someone who asked for nothing.

/** What a post has besides its details. */
export interface PostToTell extends Texts {
	of: 'post';
	id: number;
	kind: Kind;
	viewer: string | null;
	votes: number;
	pictures: number;
	/** What the AI made of it, when it is in another language. */
	english?: Texts | undefined;
}

export interface TaskToTell {
	of: 'task';
	id: number;
	title: string;
	body: string;
	pictures: number;
	/** The post it is for, and the number of its issue there. */
	about: { id: number; kind: Kind; number: number | null } | undefined;
}

export interface EpicToTell {
	of: 'epic';
	id: number;
	title: string;
	goal: string;
	release: string | null;
}

export type ToTell = PostToTell | TaskToTell | EpicToTell;

/** Nothing anyone sees, and enough for GitHub not to make a link of what comes after. */
const APART = '&#8203;';

function text(words: string, first: boolean): string {
	const safe = words
		.replace(/[\\`*_~[\]<>|&$]/g, '\\$&')
		.replace(/([@#])(?=[\w-])/g, `$1${APART}`)
		.replace(/\bGH-(?=\d)/gi, `$&${APART}`);
	// At the start of a line, these would begin a list or a title.
	return first
		? safe.replace(/^(\s*)([-+=#])/, '$1\\$2').replace(/^(\s*\d+)([.)])/, '$1\\$2')
		: safe;
}

/** As many signs as it takes: one more than there are in a row inside. */
function fence(inside: string, least: number): string {
	const longest = Math.max(0, ...[...inside.matchAll(/`+/g)].map(([signs]) => signs.length));
	return '`'.repeat(Math.max(least, longest + 1));
}

const MARKS = { bold: '**', italic: '*', strike: '~~' } as const;

function line(inside: Inline[], first = true): string {
	return inside
		.map((one, at) => {
			const starts = at === 0 ? first : inside[at - 1]?.kind === 'break';
			switch (one.kind) {
				case 'text':
				case 'entry':
					// The archive is for the team only: on GitHub, its numbers lead nowhere.
					return text(one.text, starts);
				case 'break':
					return '\\\n';
				case 'code': {
					const signs = fence(one.text, 1);
					const room = /^`|`$/.test(one.text) ? ' ' : '';
					return `${signs}${room}${one.text}${room}${signs}`;
				}
				case 'link': {
					const address = one.address.replace(/[<>\\]/g, encodeURIComponent);
					return one.site === undefined
						? `<${address}>`
						: `[${line(one.inside, false)}](<${address}>)`;
				}
				default:
					return `${MARKS[one.kind]}${line(one.inside, false)}${MARKS[one.kind]}`;
			}
		})
		.join('');
}

const within = (start: string, next: string, inside: string) =>
	inside
		.split('\n')
		.map((one, at) => (at === 0 ? start : one === '' ? next.trimEnd() : next) + one)
		.join('\n');

function block(one: Block): string {
	switch (one.kind) {
		case 'paragraph':
			return line(one.inside);
		case 'code': {
			const signs = fence(one.text, 3);
			return `${signs}\n${one.text}\n${signs}`;
		}
		case 'quote':
			return within('> ', '> ', blocks(one.inside));
		case 'list':
			return one.items
				.map((item, at) => {
					const start = one.from === undefined ? '- ' : `${String(one.from + at)}. `;
					return within(start, ' '.repeat(start.length), blocks(item));
				})
				.join('\n');
	}
}

const blocks = (all: Block[]): string => all.map(block).join('\n\n');

/** What someone wrote on the hub, for GitHub. */
export const forGitHub = (written: string): string => blocks(readWritten(written));

const people = (count: number, one: string, more: string) =>
	`${String(count)} ${count === 1 ? `person ${one}` : `people ${more}`}`;

export const postAddressOf = (
	site: string,
	{ id, kind }: Pick<PostToTell, 'id' | 'kind'>
): string => `${site}/${boardOf(kind)}/${String(id)}`;

/** Its page on the hub. */
export function addressOf(site: string, one: ToTell): string {
	if (one.of === 'post') return postAddressOf(site, one);
	return `${site}/tasks/${one.of === 'epic' ? 'epics/' : ''}${String(one.id)}`;
}

/** What they wrote themselves, under what it says in English. */
const original = ({ title, body, steps, why }: Texts): string =>
	[
		'### What they wrote',
		'The text above is a translation by AI.',
		`**${text(title, false)}**`,
		...[body, steps, why].map((one) => one && forGitHub(one))
	]
		.filter(Boolean)
		.join('\n\n');

const seen = (pictures: number) => (pictures === 1 ? 'a picture' : `${String(pictures)} pictures`);

/** What anyone finds at that address: the page of a task or of an epic is not for everyone. */
const FOR_THE_TEAM = 'That page is for the team.';

function taskParts(site: string, { body, pictures, about }: TaskToTell): (string | undefined)[] {
	const post = about && (about.number ? `#${String(about.number)}` : postAddressOf(site, about));
	return [
		forGitHub(body),
		post && `For ${post}`,
		'---',
		pictures > 0 ? `It has ${seen(pictures)} there. ${FOR_THE_TEAM}` : FOR_THE_TEAM
	];
}

const epicParts = ({ goal, release }: EpicToTell): (string | undefined)[] => [
	forGitHub(goal),
	release ? `For Aurora ${text(release, false)}` : undefined,
	'---',
	FOR_THE_TEAM
];

/** The issue of a post, a task or an epic. */
export function issueOf(site: string, one: ToTell): { title: string; body: string } {
	if (one.of === 'post') return postIssue(site, one);
	const parts = one.of === 'task' ? taskParts(site, one) : epicParts(one);
	const last = parts.pop();
	const all = [...parts, `From Aurora Hub: ${addressOf(site, one)}`, last];
	return { title: one.title, body: all.filter(Boolean).join('\n\n') };
}

/** The issue of a post. English, the language of the project. */
function postIssue(site: string, post: PostToTell): { title: string; body: string } {
	const { kind, viewer, votes, pictures, english } = post;
	const { title, body, steps, why } = english ?? post;
	const count =
		kind === 'problem'
			? people(votes, 'has this problem', 'have this problem')
			: people(votes, 'wants this', 'want this');
	const parts = [
		forGitHub(body),
		steps && `### How to see it\n\n${forGitHub(steps)}`,
		why && `### Why it would help\n\n${forGitHub(why)}`,
		viewer && `### Aurora\n\n${block({ kind: 'code', text: viewer })}`,
		english && original(post),
		'---',
		`From Aurora Hub: ${addressOf(site, post)}`,
		`${count}${pictures > 0 ? `, and it has ${seen(pictures)} there` : ''}. Whoever follows it reads there how it goes.`
	];
	return { title, body: parts.filter(Boolean).join('\n\n') };
}
