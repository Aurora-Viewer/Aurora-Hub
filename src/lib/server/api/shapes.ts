import type { TaskNews } from '../../bell.ts';
import { boardOf, type Kind, type PictureRow, type PostRow, type Status } from '../../board.ts';
import type { EpicName, LinkedPost, TaskRow } from '../../tasks.ts';

// What agents read, the same everywhere: the number of a thing, its words, and its address on the hub.

export const postAt = (site: string, { id, kind }: { id: number; kind: Kind }) =>
	`${site}/${boardOf(kind)}/${String(id)}`;
export const taskAt = (site: string, id: number) => `${site}/tasks/${String(id)}`;
export const epicAt = (site: string, id: number) => `${site}/tasks/epics/${String(id)}`;
export const entryAt = (site: string, number: number) => `${site}/tasks/archive/${String(number)}`;
export const crashAt = (site: string, id: number) => `${site}/crashes?group=${String(id)}`;
export const testAt = (site: string, id: number) => `${site}/tests/${String(id)}`;

/** A post that something else names. */
export const namePost = (
	site: string,
	one: { id: number; kind: Kind; title: string; status: Status; releasedIn: string | null }
) => ({
	number: one.id,
	kind: one.kind,
	title: one.title,
	status: one.status,
	releasedIn: one.releasedIn ?? undefined,
	address: postAt(site, one)
});
export const nameLinked = (site: string, one: LinkedPost | undefined) => one && namePost(site, one);

/** A post in a list. */
export const showPost = (site: string, one: PostRow) => ({
	...namePost(site, one),
	begins: one.excerpt,
	whyNotPlanned: one.whyNot ?? undefined,
	votes: one.votes,
	comments: one.comments,
	changedAt: one.changedAt
});

export const nameEpic = (site: string, one: EpicName | undefined) =>
	one && { number: one.id, title: one.title, address: epicAt(site, one.id) };

/** A task in a list. Who holds it and what matters most are for the team. */
export const showTask = (site: string, one: TaskRow, team: boolean) => ({
	number: one.id,
	title: one.title,
	column: one.column,
	priority: one.priority ?? undefined,
	labels: one.labels,
	epic: nameEpic(site, one.epic),
	issue: one.issue?.address,
	...(team && {
		holder: one.holder?.username ?? null,
		important: one.highlight ? (one.highlight.why ?? true) : undefined,
		comments: one.comments
	}),
	address: taskAt(site, one.id)
});

/** A task that another one goes with. Everyone who reads that one reads this, so nobody is named. */
export const nameTask = (site: string, { id, title, column }: TaskRow) => ({
	task: id,
	title,
	column,
	address: taskAt(site, id)
});

/** Pictures that everyone can open. An agent reads which ones may be for adults before it does. */
export const showPictures = (site: string, all: PictureRow[]) =>
	all.map(({ id, adult }) => ({ address: `${site}/pictures/${id}/large`, adult }));

/** What is new on a task. Its owner has the same line in the bell. */
export const showNews = (site: string, { id, title, at, unread, news }: TaskNews) => ({
	task: id,
	title,
	at,
	unread,
	what: news,
	address: taskAt(site, id)
});
