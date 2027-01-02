import type { ArchivedColumn, ArchivedEntry } from '../../archive.ts';
import { LONGEST_BROUGHT, LONGEST_BROUGHT_TITLE } from '../../importing.ts';
import { PRIORITIES } from '../../tasks.ts';
import { pause } from './asking.ts';
import { withoutNames } from './texts.ts';

// It's a Plan, the task list of the team before the hub, and how a task of it becomes an entry of the
// archive (docs/SPEC.md, section 12). Only scripts/import reads this, on a PC.

export interface PlanSetup {
	columns: { id: number; name: string; stateType: string }[];
	labels: { id: number; name: string }[];
	/** The names of who works there. */
	people: string[];
}

/** A task, as the board gives it. */
export interface PlanIssue {
	id: number;
	/** The 41 of "AV-41". */
	sequenceNumber: number;
	title: string;
	description: string | null;
	columnId: number;
	labelIds: number[];
	priority: string | null;
	initiative: { title: string } | null;
	archivedAt: string | null;
	createdAt: string;
}

export interface PlanComment {
	body: string;
	createdAt: string;
	actorName?: string | null;
	replies?: PlanComment[];
}

/** What the board does not say of a task. */
export interface PlanMore {
	/** With the answers, in any order. */
	comments: PlanComment[];
	/** The numbers of the tasks it is linked to. */
	links: number[];
}

const REST = '\n\n…\n\nThe rest stayed in It’s a Plan.';

/** The start of a text that is longer than what the hub takes. */
function cut(text: string): string {
	if (text.length <= LONGEST_BROUGHT) return text;
	const start = text.slice(0, LONGEST_BROUGHT - REST.length - 10).trimEnd();
	// A cut in some code closes it.
	const isOpen = (start.match(/^\s*```/gm)?.length ?? 0) % 2 === 1;
	return start + (isOpen ? '\n```' : '') + REST;
}

/** Where it goes. Nowhere once it is done or cancelled. */
function columnOf({ columns }: PlanSetup, id: number): ArchivedColumn | undefined {
	const column = columns.find((one) => one.id === id);
	if (column?.stateType === 'backlog') return 'backlog';
	if (column?.stateType === 'unstarted') return 'todo';
	if (column?.stateType !== 'started') return undefined;
	return /^grid check$/i.test(column.name.trim()) ? 'check' : 'doing';
}

/** Nobody's name, nor an e-mail address. A name in the address of a page stays: it would lead nowhere. */
function withoutPeople(text: string, names: string[], always: string[]): string {
	const words = text.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi, '…');
	return always.reduce(
		(said, name) =>
			said.replace(
				new RegExp(`(?<![\\p{L}\\d_/@.-])@?${RegExp.escape(name)}(?![\\p{L}\\d_-])`, 'giu'),
				'someone'
			),
		withoutNames(words, names)
	);
}

const once = <One>(all: One[]): One[] => [...new Set(all)];

/** What the hub keeps of a task. Nothing when it stays there. */
export function toEntry(
	one: PlanIssue,
	setup: PlanSetup,
	more: PlanMore,
	/** Of everyone there. One that is a word like the others is taken out after an "@" only. */
	names: string[],
	/** What is taken out wherever it is said. */
	always: string[] = []
): ArchivedEntry | undefined {
	const column = columnOf(setup, one.columnId);
	if (!column || one.archivedAt) return undefined;
	const clean = (text: string) => withoutPeople(text, names, always).trim();
	const say = (text: string) => cut(clean(text));
	const title = clean(one.title).replace(/\s+/g, ' ');
	return {
		number: one.sequenceNumber,
		title:
			title.length > LONGEST_BROUGHT_TITLE
				? `${title.slice(0, LONGEST_BROUGHT_TITLE - 1).trimEnd()}…`
				: title,
		body: say(one.description ?? ''),
		column,
		priority: PRIORITIES.find((priority) => priority === one.priority) ?? null,
		labels: once(
			one.labelIds.flatMap((id) => setup.labels.find((label) => label.id === id)?.name.trim() ?? [])
		),
		epic: one.initiative?.title.trim() || null,
		links: once(more.links).filter((number) => number !== one.sequenceNumber),
		comments: more.comments
			.map(({ body, createdAt }) => ({ at: new Date(createdAt).toISOString(), body: say(body) }))
			.filter(({ body }) => body !== '')
			.sort((a, b) => a.at.localeCompare(b.at)),
		at: new Date(one.createdAt).toISOString()
	};
}

/** Why It's a Plan cannot be read, in a sentence. It never has the key. */
export class PlanTrouble extends Error {}

const MOST_TURNS = 6;
const LONGEST_WAIT = 120_000;

interface Options {
	/** "https://…", without what comes after for a project. */
	api: string;
	/** "team.AV". */
	project: string;
	key: string;
	ask?: (address: string, request: RequestInit) => Promise<Response>;
	wait?: (time: number) => Promise<void>;
}

/** Asks It's a Plan. It only reads. The key goes in a header, and nowhere else. */
export function openPlan({ api, project, key, ask = fetch, wait = pause }: Options) {
	if (!/^https:\/\/[^\s/]+/.test(api)) {
		throw new PlanTrouble('The address of It’s a Plan starts with https://');
	}
	const site = api.replace(/\/+$/, '');
	const base = `${site}/projects/${encodeURIComponent(project)}`;

	async function get<Read>(address: string): Promise<Partial<Read>> {
		for (let turn = 1; ; turn++) {
			let why: string;
			let time = turn * 2000;
			try {
				const answer = await ask(address, {
					headers: { 'x-api-key': key, accept: 'application/json' },
					// Another site would get the key with it. Its answer then says that it is elsewhere.
					redirect: 'manual',
					signal: AbortSignal.timeout(LONGEST_WAIT)
				});
				if (answer.ok) return ((await answer.json()) ?? {}) as Partial<Read>;
				await answer.body?.cancel();
				why = `answered ${String(answer.status)}`;
				if (answer.status === 429) {
					time = Math.min(Number(answer.headers.get('retry-after')) * 1000 || 30_000, LONGEST_WAIT);
				} else if (answer.status < 500) {
					throw new PlanTrouble(`It’s a Plan ${why} to ${address}`);
				}
			} catch (reason) {
				if (reason instanceof PlanTrouble) throw reason;
				why = 'did not answer';
			}
			if (turn === MOST_TURNS) throw new PlanTrouble(`It’s a Plan ${why} to ${address}`);
			await wait(time);
		}
	}

	return {
		async setup(): Promise<PlanSetup> {
			const { columns, labels, assignees } = await get<
				PlanSetup & { assignees: { name?: string | null; username?: string | null }[] }
			>(base);
			if (!Array.isArray(columns)) throw new PlanTrouble(`There are no columns at ${base}`);
			const people = (assignees ?? []).flatMap(({ name, username }) => [
				name ?? '',
				username ?? ''
			]);
			return { columns, labels: labels ?? [], people: once(people.filter(Boolean)) };
		},

		/** Every task there, those that are done too. */
		async board(): Promise<PlanIssue[]> {
			const { issues } = await get<{ issues: PlanIssue[] }>(`${base}/issues/board`);
			if (!Array.isArray(issues)) throw new PlanTrouble(`There is no list of tasks at ${base}`);
			return issues;
		},

		/** What the board does not say of a task. */
		async more(id: number): Promise<PlanMore> {
			// A task has its own address, outside of its project.
			const path = `${site}/issues/${String(id)}`;
			const { links = [] } = await get<{ links: { issue?: { sequenceNumber?: number } }[] }>(path);
			const comments: PlanComment[] = [];
			for (let cursor: string | null | undefined = ''; cursor !== undefined;) {
				const query = new URLSearchParams({ filter: 'comments', order: 'asc', limit: '100' });
				if (cursor) query.set('cursor', cursor);
				const address = `${path}/feed?${String(query)}`;
				const { items, nextCursor }: { items?: PlanComment[]; nextCursor?: string | null } =
					await get(address);
				if (!Array.isArray(items)) throw new PlanTrouble(`There are no comments at ${path}`);
				const all = items.flatMap((one) => [one, ...(one.replies ?? [])]);
				// What changed is in the same list, without words.
				comments.push(...all.filter((one) => typeof one.body === 'string'));
				cursor = nextCursor ?? undefined;
			}
			return { comments, links: links.flatMap(({ issue }) => issue?.sequenceNumber ?? []) };
		}
	};
}
