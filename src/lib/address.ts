import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import {
	BOARDS,
	boardOf,
	COMMENTS_SHOWN,
	KINDS,
	LONGEST_TITLE,
	readTyped,
	ROWS_PER_PAGE,
	writeSearch,
	type Board,
	type BoardSearch,
	type Kind
} from './board.ts';
import type { EventKind, Which } from './calendar.ts';
import { FIRST_LANGUAGE, writeBlogSearch, type BlogSearch } from './blog.ts';
import type { Locale } from './i18n/index.ts';
import { writeCrashPlace, type CrashPlace } from './crashes.ts';
import { writeFeedPlace, type FeedPlace } from './feed.ts';
import { GITHUB_ASKS, type GitHubCame, type LinkingCame } from './github.ts';
import { writeMemberSearch, type MemberSearch } from './members.ts';
import type { Shows } from './releases.ts';
import { writeInboxSearch, type InboxSearch, type Topic } from './requests.ts';
import type { Role } from './roles.ts';
import { writeTaskSearch, type TaskSearch } from './tasks.ts';
import { writeArchiveSearch, type ArchiveSearch } from './archive.ts';

/** The address of a list, with what is searched in it. */
export function boardAddress(board: Board, search: Partial<BoardSearch>): ResolvedPathname {
	return resolve(`${board}${writeSearch(search)}`);
}

interface PostId {
	id: number;
	kind: Kind;
}

/** What a moderator is asked about before it is hidden: the post, or one of its comments. */
export type Hiding = 'post' | number;

/** What the page of a post asks: that, why it matters most, or what is wrong with it. */
export type Asked = Hiding | 'highlight' | { report: Hiding };

/** The page of a post, with that many comments, and that question. The team can read it in English. */
export function postAddress(
	post: PostId,
	comments?: number,
	asked?: Asked,
	english = false
): ResolvedPathname {
	const params = new URLSearchParams();
	if (english) params.set('english', 'yes');
	if (comments && comments !== COMMENTS_SHOWN) params.set('comments', String(comments));
	if (asked === 'highlight') params.set('highlight', 'yes');
	else if (typeof asked === 'object') params.set('report', String(asked.report));
	else if (asked) params.set('hide', String(asked));
	const text = params.toString();
	return resolve(`${boardOf(post.kind)}/${String(post.id)}${text && (`?${text}` as const)}`);
}

/** Where its author changes a post. */
export const correctAddress = (post: PostId): ResolvedPathname =>
	resolve('/[board=board]/[id=number]/edit', { board: boardOf(post.kind), id: post.id });

/** What this page asks about, before it is hidden or for a report. */
export function readHiding(
	params: Pick<URLSearchParams, 'get'>,
	what: 'hide' | 'report' = 'hide'
): Hiding | undefined {
	const about = params.get(what) ?? '';
	return about === 'post' ? about : readNumbers(about)[0];
}

export const readsEnglish = (params: Pick<URLSearchParams, 'get'>): boolean =>
	params.get('english') === 'yes';

/** The same page, for someone who signs in and comes back. */
export function signInFor(post: PostId, why: Reason): ResolvedPathname {
	// Not postAddress: on the server, an address starts from the page that shows it.
	return signInAddress(`/${boardOf(post.kind)}/${String(post.id)}`, why);
}

/** What a visitor pressed. The first two are done for them once they are signed in. */
export const REASONS = ['vote', 'follow', 'comment', 'post', 'contact'] as const;
export type Reason = (typeof REASONS)[number];

/** Sign in, then come back to this page. */
export function signInAddress(from: string, why?: Reason): ResolvedPathname {
	const params = new URLSearchParams();
	if (from !== '/') params.set('to', from);
	if (why) params.set('why', why);
	const text = params.toString();
	return resolve(text ? `/sign-in?${text}` : '/sign-in');
}

export function readReason(why: string | null): Reason | undefined {
	return REASONS.find((known) => known === why);
}

/** The page to come back to, when it is one of the hub: a link must not send people elsewhere. */
export function readReturn(to: string | null, origin: string): string {
	const back = to?.startsWith('/') ? URL.parse(to, origin) : null;
	if (!back || back.origin !== origin || /^\/sign-(in|out)\b/.test(back.pathname)) return '/';
	return back.pathname + back.search;
}

/** The post whose page this is. */
export function readPostAddress(path: string): { board: Board; id: number } | undefined {
	const [, name, id] = /^\/([a-z]+)\/([1-9][0-9]{0,8})$/.exec(path) ?? [];
	const board = BOARDS.find((one) => one === name);
	return board && { board, id: Number(id) };
}

/** How far someone is in posting. It is all in the address, so Back and a reload keep it. */
export interface Posting {
	kind: Kind;
	title: string;
	step: 1 | 2;
	/** The posts they said are different from theirs. */
	not: number[];
	/** The test that failed, whose steps are filled in. */
	test?: number | undefined;
}

const MOST_NOT = 20;

export function readPosting(params: URLSearchParams): Posting {
	return {
		kind: KINDS.find((kind) => kind === params.get('kind')) ?? 'problem',
		title: readTitle(params.get('title')),
		step: params.get('step') === '2' ? 2 : 1,
		not: readNumbers(params.getAll('not').join('.')),
		test: readNumbers(params.get('test') ?? '')[0]
	};
}

/** The number of a post, typed alone or in its address. */
export function readPostNumber(text: string): number | undefined {
	const [, alone, inAddress] =
		/^#?([1-9][0-9]{0,8})$|\/(?:problems|ideas)\/([1-9][0-9]{0,8})(?![0-9])/.exec(text.trim()) ??
		[];
	return Number(alone ?? inAddress) || undefined;
}

/** With fewer, the first ones would come back before the end of a long queue. */
export const MOST_SKIPPED = 300;

/**
 * The moderation queue. Those that were skipped come last; two posts can be put side by side, whether
 * they wait or not. Those in another language can be read in English.
 */
export function moderationAddress({
	skipped = [],
	pair = [],
	english = []
}: {
	skipped?: number[];
	pair?: number[] | undefined;
	english?: number[];
} = {}): ResolvedPathname {
	const params = new URLSearchParams();
	if (pair.length > 0) params.set('pair', pair.join('.'));
	if (english.length > 0) params.set('english', english.join('.'));
	if (skipped.length > 0) params.set('skipped', skipped.slice(-MOST_SKIPPED).join('.'));
	const text = params.toString();
	return resolve(text ? `/moderation?${text}` : '/moderation');
}

/** Blocked people, and the question about whoever wrote this. */
export function blocksAddress(wrote?: { post: number } | { comment: number }): ResolvedPathname {
	if (!wrote) return resolve('/moderation/blocked');
	const [[what, id] = []] = Object.entries(wrote);
	return resolve(`/moderation/blocked?${String(what)}=${String(id)}`);
}

/** The pages of a profile. */
const PROFILE = {
	posts: '/profile',
	following: '/profile/following',
	settings: '/profile/settings'
} as const;
export type ProfilePage = keyof typeof PROFILE;

/** What the settings ask a second time before they do it. */
export const ASKS = ['others', 'delete'] as const;
export type Ask = (typeof ASKS)[number];

interface ProfileView {
	rows?: number;
	/** Posts that were in the list when it was opened, and stay until it is left. */
	kept?: number[];
	ask?: Ask;
	/** Every device, not only the last ones. */
	all?: boolean;
}

export function profileAddress(
	page: ProfilePage,
	{ rows, kept = [], ask, all }: ProfileView = {}
): ResolvedPathname {
	const params = new URLSearchParams();
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	if (kept.length > 0) params.set('kept', kept.slice(-MOST_NOT).join('.'));
	if (all) params.set('devices', 'all');
	if (ask) params.set('ask', ask);
	const text = params.toString();
	return resolve(text ? `${PROFILE[page]}?${text}` : PROFILE[page]);
}

/** Where a member lets their AI agents in, and the list of what those can do. */
export const agentsAddress = (page: 'tokens' | 'tools' = 'tokens'): ResolvedPathname =>
	resolve(page === 'tools' ? '/agents/tools' : '/agents');

/** "My work". */
export function workAddress(rows = 0): ResolvedPathname {
	return resolve(rows > ROWS_PER_PAGE ? `/work?rows=${String(rows)}` : '/work');
}

/** The team's tasks, with what is searched in them. Whoever removed one can put it back from there. */
export function tasksAddress(search: Partial<TaskSearch> = {}, removed?: number): ResolvedPathname {
	const params = new URLSearchParams(writeTaskSearch(search));
	if (removed) params.set('removed', String(removed));
	const text = params.toString();
	return resolve(text ? `/tasks?${text}` : '/tasks');
}

/** What the page of a task or of an epic asks, one thing at a time. */
export const TASK_ASKS = ['edit', 'highlight', 'link', 'close', ...GITHUB_ASKS] as const;
export type TaskAsk = (typeof TASK_ASKS)[number];

export const readTaskAsk = (params: Pick<URLSearchParams, 'get'>): TaskAsk | undefined =>
	TASK_ASKS.find((one) => one === params.get('ask'));

/** A task, with what it asks, or with what someone looks for to relate to it. */
export function taskAddress(id: number, ask?: TaskAsk, find = ''): ResolvedPathname {
	const params = new URLSearchParams();
	if (find) params.set('find', find);
	if (ask) params.set('ask', ask);
	const text = params.toString();
	return resolve(`tasks/${String(id)}${text && (`?${text}` as const)}`);
}

/** The epics that are open, or those that are over. */
export const epicsAddress = (closed = false): ResolvedPathname =>
	resolve(closed ? '/tasks/epics?closed=yes' : '/tasks/epics');

/** An epic, with what someone looks for to add to it. */
export function epicAddress(
	id: number,
	{ ask, find }: { ask?: TaskAsk | undefined; find?: string } = {}
): ResolvedPathname {
	const params = new URLSearchParams();
	if (find) params.set('find', find);
	if (ask) params.set('ask', ask);
	const text = params.toString();
	return resolve(`tasks/epics/${String(id)}${text && (`?${text}` as const)}`);
}

/** The old task list, with what is searched in it. */
export function archiveAddress(search: Partial<ArchiveSearch> = {}): ResolvedPathname {
	const text = writeArchiveSearch(search);
	return resolve(text ? `/tasks/archive?${text}` : '/tasks/archive');
}

export const entryAddress = (number: number): ResolvedPathname =>
	resolve(`tasks/archive/${String(number)}`);

/** The tests, open or closed. Whoever removed one can put it back from there. */
export function testsAddress({
	closed,
	removed
}: { closed?: boolean; removed?: number } = {}): ResolvedPathname {
	const params = new URLSearchParams();
	if (closed) params.set('closed', 'yes');
	if (removed) params.set('removed', String(removed));
	const text = params.toString();
	return resolve(text ? `/tests?${text}` : '/tests');
}

/** A test, with their answer open to change it, or saying that it was just saved. */
export const testAddress = (id: number, what?: 'answer' | 'saved'): ResolvedPathname =>
	resolve(`tests/${String(id)}${what ? (`?${what}=yes` as const) : ''}`);

export const editTestAddress = (id: number): ResolvedPathname =>
	resolve(`tests/${String(id)}/edit`);

/** Writing a test, about a task or a post, or from a merged pull request. */
export function newTestAddress({
	task,
	post,
	pull
}: { task?: number; post?: number; pull?: string } = {}): ResolvedPathname {
	const params = new URLSearchParams();
	if (task) params.set('task', String(task));
	if (post) params.set('post', String(post));
	if (pull) params.set('pull', pull);
	const text = params.toString();
	return resolve(text ? `/tests/new?${text}` : '/tests/new');
}

/** The number of a task, typed alone or in its address. */
export function readTaskNumber(text: string): number | undefined {
	const [, alone, inAddress] =
		/^#?([1-9][0-9]{0,8})$|\/tasks\/([1-9][0-9]{0,8})(?![0-9])/.exec(text.trim()) ?? [];
	return Number(alone ?? inAddress) || undefined;
}

/** The founders' pages. */
export function membersAddress(search: Partial<MemberSearch> = {}): ResolvedPathname {
	const text = writeMemberSearch(search);
	return resolve(text ? `/members?${text}` : '/members');
}

export function rolesAddress(role?: Role): ResolvedPathname {
	return resolve(role ? `/members/roles?role=${role}` : '/members/roles');
}

export function settingsAddress(page: 'general' | 'activity', rows = 0): ResolvedPathname {
	if (page === 'general') return resolve('/settings');
	return resolve(
		rows > ROWS_PER_PAGE ? `/settings/activity?rows=${String(rows)}` : '/settings/activity'
	);
}

/** Where a founder brings what the boards before the hub had. */
export const importAddress = (): ResolvedPathname => resolve('/settings/import');

/** Where its page sends the posts, an article, and a picture with where it goes. */
export const sendAddresses = {
	posts: resolve('/settings/import/posts'),
	article: resolve('/settings/import/article'),
	picture: (at: Record<string, string>) =>
		resolve(`/settings/import/picture?${String(new URLSearchParams(at))}`)
};

/** Where a founder brings the old task list, and where its page sends it. */
export const bringPageAddress = (): ResolvedPathname => resolve('/settings/archive');
export const bringAddress = resolve('/settings/archive/entries');

/** The switch of the maintenance. */
export const maintenanceAddress = (): ResolvedPathname => resolve('/settings#read-only-title');

/** The settings, once back from GitHub, and how it went. */
export const backFromGitHub = (came: GitHubCame): ResolvedPathname =>
	resolve(`/settings?github=${came}#github-title`);

/** Back in the settings of their profile, once GitHub said which account is theirs. */
export const backFromLinking = (came?: LinkingCame): ResolvedPathname =>
	resolve(
		came ? `/profile/settings?github=${came}#github-title` : '/profile/settings#github-title'
	);

/** Back where they answer pull requests, when they came from there. */
export const backToReviews = (came?: LinkingCame): ResolvedPathname =>
	resolve(came ? `/reviews?github=${came}` : '/reviews');

/** A title is one line. */
export function readTitle(text: string | null): string {
	return readTyped((text ?? '').replace(/\s+/g, ' ')).slice(0, LONGEST_TITLE);
}

/** The numbers of some posts, as an address or a form has them: 12.40.7 */
export function readNumbers(text: string, most = MOST_NOT): number[] {
	const numbers = text.split('.').filter((one) => /^[1-9][0-9]{0,8}$/.test(one));
	return [...new Set(numbers.map(Number))].slice(-most);
}

function writePosting({ kind, title, step, not, test }: Partial<Posting>): string {
	const params = new URLSearchParams();
	if (kind && kind !== 'problem') params.set('kind', kind);
	if (title) params.set('title', title);
	if (step === 2) params.set('step', '2');
	if (not?.length) params.set('not', not.slice(-MOST_NOT).join('.'));
	if (test) params.set('test', String(test));
	return params.toString();
}

export function postingAddress(posting: Partial<Posting>): ResolvedPathname {
	const text = writePosting(posting);
	return resolve(text ? `/post?${text}` : '/post');
}

/** The same step, for the button that does this. */
export function postingAction(name: 'create' | 'same', posting: Posting): string {
	return `?/${name}&${writePosting(posting)}`;
}

/** Posting, for a visitor who has to sign in first. */
export function signInToPost(posting: Partial<Posting>): ResolvedPathname {
	const text = writePosting(posting);
	return signInAddress(text ? `/post?${text}` : '/post', 'post');
}

/** Writing to the team. What was typed as the title of a post is not typed again. */
export function contactAddress({
	topic,
	subject
}: { topic?: Topic; subject?: string } = {}): ResolvedPathname {
	const params = new URLSearchParams();
	if (topic) params.set('topic', topic);
	if (subject) params.set('subject', subject);
	const text = params.toString();
	return resolve(text ? `/contact?${text}` : '/contact');
}

/** What someone wrote to the team, and one of them. */
export const requestsAddress = (id?: number): ResolvedPathname =>
	resolve(id ? `requests/${String(id)}` : '/requests');

/** The team's inbox, with what is searched in it, and one request beside it. */
export function inboxAddress(search: Partial<InboxSearch> = {}, id?: number): ResolvedPathname {
	const text = writeInboxSearch(search);
	return resolve(`inbox${id ? (`/${String(id)}` as const) : ''}${text && (`?${text}` as const)}`);
}

/** The answers the team has ready, one of them being changed or a new one written. */
export const repliesAddress = (edit?: number | 'new'): ResolvedPathname =>
	resolve(edit ? `/inbox/replies?edit=${String(edit)}` : '/inbox/replies');

/** Their pull requests, with this one open. */
export const pullsAddress = (number?: number): ResolvedPathname =>
	resolve(number ? `/pull-requests?pr=${String(number)}` : '/pull-requests');

/** The pull requests that wait for the team, with this one open. */
export const reviewsAddress = (number?: number): ResolvedPathname =>
	resolve(number ? `/reviews?pr=${String(number)}` : '/reviews');

export const readPull = (params: Pick<URLSearchParams, 'get'>): number | undefined =>
	readNumbers(params.get('pr') ?? '')[0];

/** The wall of the team, with what is open on it. */
export function feedAddress(place: Partial<FeedPlace> = {}): ResolvedPathname {
	const text = writeFeedPlace(place);
	return resolve(text ? `/feed?${text}` : '/feed');
}

/** What the calendar shows: a month or a list, one event with its details, and what is asked of it. */
interface CalendarView {
	month?: string | undefined;
	list?: boolean;
	rows?: number;
	event?: string | undefined;
	ask?: 'change' | 'remove' | undefined;
}

export function calendarAddress(view: CalendarView = {}): ResolvedPathname {
	const { month, list, rows = 0, event, ask } = view;
	const params = new URLSearchParams();
	if (list) params.set('view', 'list');
	if (month) params.set('month', month);
	if (rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	if (event) params.set('event', event);
	if (event && ask) params.set('ask', ask);
	const text = params.toString();
	return resolve(text ? `/calendar?${text}` : '/calendar');
}

/** What goes in the next release, one list of it. */
export function releasesAddress(shows: Shows = 'merged', rows = 0): ResolvedPathname {
	const params = new URLSearchParams();
	if (shows !== 'merged') params.set('show', shows);
	if (rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	const text = params.toString();
	return resolve(text ? `/releases?${text}` : '/releases');
}

/** The form of a new event, on that day, or of one that is there. */
export function eventAddress(
	asked: { day?: string; kind?: EventKind } | { event: string; which: Which }
): ResolvedPathname {
	const params = new URLSearchParams();
	for (const [name, value] of Object.entries(asked)) if (value) params.set(name, value);
	const text = params.toString();
	return resolve(text ? `/calendar/event?${text}` : '/calendar/event');
}

/** The crashes of the viewer, with what is searched in them, and one group open. */
export function crashesAddress(place: Partial<CrashPlace> = {}): ResolvedPathname {
	const text = writeCrashPlace(place);
	return resolve(text ? `/crashes?${text}` : '/crashes');
}

/** One group, from another page: it is open, and in sight. */
export const crashAddress = (id: number): ResolvedPathname =>
	resolve(`/crashes?${writeCrashPlace({ group: id })}#crash-${String(id)}`);

/** The posts of the blog, with what is looked for in them. */
export function blogAddress(search: Partial<BlogSearch> = {}): ResolvedPathname {
	const text = writeBlogSearch(search);
	return resolve(text ? `/blog?${text}` : '/blog');
}

export interface BlogPlace {
	/** The second step. The first one is without it. */
	step?: 'publish';
	/** The one that is written. English is without it. */
	language?: Locale | undefined;
	/** The language in which one reads how it will be. */
	preview?: Locale | undefined;
	/** A second question. */
	ask?: 'unpublish' | 'remove';
}

/** One of them, for who writes it. */
export function blogPostAddress(id: number, place: BlogPlace = {}): ResolvedPathname {
	const { step, language, preview, ask } = place;
	const params = new URLSearchParams();
	if (step) params.set('step', step);
	if (language && language !== FIRST_LANGUAGE) params.set('language', language);
	if (preview) params.set('preview', preview);
	if (ask) params.set('ask', ask);
	const text = params.toString();
	return resolve(`blog/${String(id)}${text ? (`?${text}` as const) : ''}`);
}
