import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Board } from '../board.ts';
import type { Subject } from '../github.ts';
import { LABEL_COLOURS, readLabelName, type Label } from '../labels.ts';
import { can } from '../roles.ts';
import { keepChange } from './activity.ts';
import { inBoard } from './board.ts';
import type { Database } from './db/index.ts';
import { epicLabel, issue, label, post, postLabel, taskLabel } from './db/schema.ts';
import { readFreeze } from './freeze.ts';
import type { Person } from './sign-in/sessions.ts';

// The labels of the team's work (docs/SPEC.md, section 7.3). They have the names they have on GitHub,
// and go both ways: src/lib/server/github.

const all = {
	id: label.id,
	name: label.name,
	colour: label.colour,
	isKind: label.isKind,
	inFreeze: label.inFreeze
};

/** All of them: what kind of work it is first, then the parts of Aurora from A to Z. */
export function readLabels(db: Database): Promise<Label[]> {
	return db
		.select(all)
		.from(label)
		.orderBy(desc(label.isKind), sql`case when ${label.isKind} then ${label.id} end`, label.name);
}

/** Where the labels of a post, a task or an epic are kept, and which rows are theirs. */
function rowsOf(subject: Subject) {
	if (typeof subject === 'number') {
		return { table: postLabel, about: sql.identifier('post_id'), id: subject };
	}
	return 'task' in subject
		? { table: taskLabel, about: sql.identifier('task_id'), id: subject.task }
		: { table: epicLabel, about: sql.identifier('epic_id'), id: subject.epic };
}

/** It has this label. */
export function hasLabel(subject: Subject) {
	const { table, about, id } = rowsOf(subject);
	return sql`${label.id} in (select label_id from ${table} where ${about} = ${id})`;
}

/** Those it has. */
export async function readLabelsOf(db: Database, subject: Subject): Promise<number[]> {
	const found = await db.select({ id: label.id }).from(label).where(hasLabel(subject));
	return found.map(({ id }) => id);
}

/** Puts some on it, and takes others off. */
async function changeLabels(
	step: Database,
	subject: Subject,
	{ on = [], off = [] }: { on?: number[]; off?: number[] }
): Promise<void> {
	const { table, about, id } = rowsOf(subject);
	for (const one of on) {
		await step.execute(
			sql`insert into ${table} (${about}, label_id) values (${id}, ${one}) on conflict do nothing`
		);
	}
	for (const one of off) {
		await step.execute(sql`delete from ${table} where ${about} = ${id} and label_id = ${one}`);
	}
}

/**
 * Puts a label on something, or takes it off. During a bugfix freeze, only a founder puts one that lets
 * it start: or anyone could end the freeze, one thing at a time. Whoever calls it locked the thing.
 */
export async function putLabel(
	step: Database,
	subject: Subject,
	person: Pick<Person, 'rights'>,
	labelId: number,
	wanted: boolean,
	now: Date
): Promise<'done' | 'gone' | 'frozen'> {
	const [found] = await step.select(all).from(label).where(eq(label.id, labelId));
	if (!found) return 'gone';
	if (wanted && found.inFreeze && !can(person, 'freeze') && (await readFreeze(step, now))) {
		return 'frozen';
	}
	await changeLabels(step, subject, { [wanted ? 'on' : 'off']: [labelId] });
	return 'done';
}

/** Puts a label on a post, or takes it off. */
export async function setLabel(
	db: Database,
	board: Board,
	postId: number,
	person: Pick<Person, 'rights'>,
	labelId: number,
	wanted: boolean,
	now = new Date()
): Promise<'done' | 'gone' | 'frozen'> {
	return db.transaction(async (step) => {
		const [about] = await step
			.select({ id: post.id })
			.from(post)
			.where(inBoard(board, postId))
			.for('update');
		return about ? putLabel(step, postId, person, labelId, wanted, now) : 'gone';
	});
}

/** The colours of the labels the team adds, one after the other. The last two are of the first ones. */
const NEW_COLOURS = LABEL_COLOURS.slice(0, -2);

/** A new part of Aurora. GitHub hears of it with the first issue that has it. */
export async function addLabel(
	db: Database,
	by: { id: string },
	typed: string,
	now = new Date()
): Promise<'done' | 'name' | 'known'> {
	const name = readLabelName(typed);
	if (!name) return 'name';
	return db.transaction(async (step) => {
		const count = await step.$count(label);
		const colour = NEW_COLOURS[count % NEW_COLOURS.length] ?? 'violet';
		const added = await step
			.insert(label)
			.values({ name, colour, createdAt: now })
			.onConflictDoNothing()
			.returning({ id: label.id });
		if (added.length === 0) return 'known';
		await keepChange(step, by, { what: 'label', name, before: '', after: 'added' }, now);
		return 'done';
	});
}

/** Nothing has it any more. It stays on GitHub, where pull requests can have it too. */
export async function removeLabel(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const [gone] = await step
			.delete(label)
			.where(and(eq(label.id, id), eq(label.isKind, false)))
			.returning({ name: label.name });
		if (!gone) return false;
		const { name } = gone;
		await step
			.update(issue)
			.set({ labels: sql`array_remove(${issue.labels}, ${name})` })
			.where(sql`${name} = any(${issue.labels})`);
		await keepChange(step, by, { what: 'label', name, before: name, after: 'removed' }, now);
		return true;
	});
}

/** What can start during a freeze. One label at least: without any, nothing could. */
export async function allowLabel(
	db: Database,
	by: { id: string },
	id: number,
	wanted: boolean,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const kinds = await step.select(all).from(label).where(eq(label.isKind, true)).for('update');
		const one = kinds.find((kind) => kind.id === id);
		if (!one) return false;
		if (one.inFreeze === wanted) return true;
		if (!wanted && kinds.filter(({ inFreeze }) => inFreeze).length === 1) return false;
		await step.update(label).set({ inFreeze: wanted }).where(eq(label.id, id));
		const after = wanted ? 'allowed' : 'stopped';
		await keepChange(step, by, { what: 'label', name: one.name, before: '', after }, now);
		return true;
	});
}

/** The names of the labels it has, in the order of A to Z, as the issue keeps them. */
export async function readLabelNames(db: Database, subject: Subject): Promise<string[]> {
	const found = await db
		.select({ name: label.name })
		.from(label)
		.where(hasLabel(subject))
		.orderBy(asc(sql`${label.name} collate "C"`));
	return found.map(({ name }) => name);
}

/** Of the labels an issue has on GitHub, those that the hub has too, as its issue keeps them. */
export function knownAmong(all: string[], onIssue: string[]): string[] {
	const there = new Set(onIssue.map((name) => name.toLowerCase()));
	return all.filter((name) => there.has(name)).sort();
}

/**
 * GitHub says which labels the issue has now. What someone changed there since the last look comes to
 * the hub; what the team changed here meanwhile stays, and goes there.
 */
export async function bringLabels(
	step: Database,
	subject: Subject,
	before: string[],
	onIssue: string[]
): Promise<string[]> {
	const known = await step.select({ id: label.id, name: label.name }).from(label);
	const all = known.map(({ name }) => name);
	const there = new Set(knownAmong(all, onIssue));
	const was = new Set(before);
	const has = new Set(await readLabelsOf(step, subject));
	const changed = known.filter(
		({ id, name }) => was.has(name) !== there.has(name) && has.has(id) === was.has(name)
	);
	const [on, off] = [true, false].map((isThere) =>
		changed.filter(({ name }) => there.has(name) === isThere).map(({ id }) => id)
	) as [number[], number[]];
	await changeLabels(step, subject, { on, off });
	return [...there];
}
