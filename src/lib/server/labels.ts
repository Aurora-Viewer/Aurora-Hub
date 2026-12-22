import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Board } from '../board.ts';
import { LABEL_COLOURS, readLabelName, type Label } from '../labels.ts';
import { can } from '../roles.ts';
import { keepChange } from './activity.ts';
import { inBoard } from './board.ts';
import type { Database } from './db/index.ts';
import { issue, label, post, postLabel } from './db/schema.ts';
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

/** Those of a post. */
export async function readLabelsOf(db: Database, postId: number): Promise<number[]> {
	const found = await db
		.select({ id: postLabel.labelId })
		.from(postLabel)
		.where(eq(postLabel.postId, postId));
	return found.map(({ id }) => id);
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
		const [[about], [found]] = await Promise.all([
			step.select({ id: post.id }).from(post).where(inBoard(board, postId)).for('update'),
			step.select(all).from(label).where(eq(label.id, labelId))
		]);
		if (!about || !found) return 'gone';
		if (!wanted) {
			await step
				.delete(postLabel)
				.where(and(eq(postLabel.postId, postId), eq(postLabel.labelId, labelId)));
			return 'done';
		}
		// Or anyone could end the freeze, one post at a time.
		if (found.inFreeze && !can(person, 'freeze') && (await readFreeze(step, now))) return 'frozen';
		await step.insert(postLabel).values({ postId, labelId }).onConflictDoNothing();
		return 'done';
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

/** No post has it any more. It stays on GitHub, where pull requests can have it too. */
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

/** The names of the labels of a post, in the order of A to Z, as the issue keeps them. */
export async function readLabelNames(db: Database, postId: number): Promise<string[]> {
	const found = await db
		.select({ name: label.name })
		.from(postLabel)
		.innerJoin(label, eq(label.id, postLabel.labelId))
		.where(eq(postLabel.postId, postId))
		.orderBy(asc(sql`${label.name} collate "C"`));
	return found.map(({ name }) => name);
}

/**
 * GitHub says which labels the issue has now. What someone changed there since the last look comes to
 * the post; what the team changed here meanwhile stays, and goes there.
 */
export async function bringLabels(
	step: Database,
	postId: number,
	before: string[],
	onIssue: string[]
): Promise<string[]> {
	const known = await step.select({ id: label.id, name: label.name }).from(label);
	const there = new Set(onIssue.map((name) => name.toLowerCase()));
	const was = new Set(before);
	const has = new Set(await readLabelsOf(step, postId));
	const changed = known.filter(
		({ id, name }) => was.has(name) !== there.has(name) && has.has(id) === was.has(name)
	);
	const [come, go] = [true, false].map((isThere) =>
		changed.filter(({ name }) => there.has(name) === isThere).map(({ id }) => id)
	) as [number[], number[]];
	if (come.length > 0) {
		const added = come.map((labelId) => ({ postId, labelId }));
		await step.insert(postLabel).values(added).onConflictDoNothing();
	}
	if (go.length > 0) {
		await step
			.delete(postLabel)
			.where(and(eq(postLabel.postId, postId), inArray(postLabel.labelId, go)));
	}
	return known
		.map(({ name }) => name)
		.filter((name) => there.has(name))
		.sort();
}
