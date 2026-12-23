import {
	and,
	asc,
	desc,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	not,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { LONGEST_MORE, MOST_ROWS, type PictureSize } from '../board.ts';
import { UNDO_LASTS } from '../progress.ts';
import { can } from '../roles.ts';
import {
	seesAllTests,
	TEST_GROUPS,
	type Askable,
	type Asked,
	type Bencher,
	type TestDraft,
	type TestGroup,
	type TestPage,
	type TestRow,
	type TestStep,
	type Verdict
} from '../tests.ts';
import { readWritten } from '../writing/written.ts';
import { isShown } from './board.ts';
import type { Database } from './db/index.ts';
import { person, picture, post, task, test, testAnswer, testAsk, testStep } from './db/schema.ts';
import type { Given } from './giving.ts';
import { changePictures, readPictureRows, type SentPictures } from './pictures.ts';
import { linked, versionOf } from './tasks.ts';

// The Test bench (docs/SPEC.md, section 7.6): what there is to try in the viewer, who is asked to, and
// what they found. Whoever asks gets the tests they may see and nothing of the others; the pages ask
// first whether someone may write one.

const isThere = isNull(test.removedAt);
const isOpen = and(isThere, isNull(test.closedAt));

/** The answers that count: those about the steps as they are now. Of one kind, or all of them. */
const saidOf = (verdict?: Verdict) => sql`${testAnswer} as said
	where said.test_id = ${test.id} and said.answered_at >= ${test.stepsAt}
		${verdict ? sql`and said.verdict = ${verdict}` : sql``}`;

/** Those a test asks, one row for a person or for a group. */
const askedBy = sql`${testAsk} as asked where asked.test_id = ${test.id}`;
/** The answer comes from them. */
const theirs = sql`(said.person_id = asked.person_id or said.role = asked.role)`;

/** It asks this person, by name or with their whole group. */
const asksFor = ({ id, role }: Pick<Bencher, 'id' | 'role'>) => sql<boolean>`exists (
	select 1 from ${askedBy} and (asked.person_id = ${id} or asked.role = ${role})
)`;

const hasAnswered = (me: string) => sql<boolean>`exists (
	select 1 from ${saidOf()} and said.person_id = ${me}
)`;

/** It is all good: everyone asked by name passed, someone of each group did, and nobody failed. */
export const isGood = sql<boolean>`(
	exists (select 1 from ${askedBy})
	and not exists (select 1 from ${saidOf('failed')})
	and not exists (
		select 1 from ${askedBy} and not exists (select 1 from ${saidOf('passed')} and ${theirs})
	)
)`;

/** The tests this person may see. */
const isSeen = (who: Bencher) => (seesAllTests(who) ? undefined : asksFor(who));
/** Their answer is still missing. */
const waitsFor = (who: Bencher) => and(isOpen, asksFor(who), not(hasAnswered(who.id)));

const many = (counted: SQL) => sql<number>`(select count(*) from ${counted})`.mapWith(Number);

/** Lines of tests, wherever they are shown. */
async function readTestRows(
	db: Database,
	where: SQL | undefined,
	order: SQL[]
): Promise<TestRow[]> {
	return db
		.select({
			id: test.id,
			title: test.title,
			build: test.build,
			due: test.due,
			author: person.username,
			closedAt: test.closedAt,
			passed: many(saidOf('passed')),
			failed: many(saidOf('failed')),
			blocked: many(saidOf('blocked')),
			left: many(sql`${askedBy} and not exists (select 1 from ${saidOf()} and ${theirs})`)
		})
		.from(test)
		.leftJoin(person, eq(person.id, test.authorId))
		.where(and(isThere, where))
		.orderBy(...order)
		.limit(MOST_ROWS);
}

/** The tests that wait for this person, by date, then the others they may see, the newest first. */
export async function readTests(
	db: Database,
	who: Bencher
): Promise<{ forThem: TestRow[]; others: TestRow[] }> {
	const waits = waitsFor(who);
	const [forThem, others] = await Promise.all([
		readTestRows(db, waits, [sql`${test.due} asc nulls last`, asc(test.id)]),
		readTestRows(
			db,
			and(isOpen, isSeen(who), sql`not (${asksFor(who)} and not ${hasAnswered(who.id)})`),
			[desc(test.id)]
		)
	]);
	return { forThem, others };
}

/** Those that are over, the last one first. */
export const readClosedTests = (db: Database, who: Bencher): Promise<TestRow[]> =>
	readTestRows(db, and(isNotNull(test.closedAt), isSeen(who)), [desc(test.closedAt)]);

export const countClosedTests = (db: Database, who: Bencher): Promise<number> =>
	db.$count(test, and(isThere, isNotNull(test.closedAt), isSeen(who)));

/** How many wait for their answer. */
export const countTestsFor = (db: Database, who: Bencher): Promise<number> =>
	db.$count(test, waitsFor(who));

/** Whether the bench has something for them: a tester, or anyone who was given a test by name. */
export async function hasTests(db: Database, who: Bencher): Promise<boolean> {
	if (who.role === 'tester' || seesAllTests(who)) return true;
	return (await db.$count(test, and(isThere, asksFor(who)))) > 0;
}

/** The tests of a task or of a post, for its page: for whoever sees them all. */
export async function readTestsFor(
	db: Database,
	who: Bencher,
	about: { task: number } | { post: number }
): Promise<TestRow[]> {
	if (!seesAllTests(who)) return [];
	const where = 'task' in about ? eq(test.taskId, about.task) : eq(test.postId, about.post);
	return readTestRows(db, where, [desc(test.id)]);
}

const readSteps = (db: Database, id: number): Promise<TestStep[]> =>
	db
		.select({ text: testStep.text, expect: testStep.expect })
		.from(testStep)
		.where(eq(testStep.testId, id))
		.orderBy(asc(testStep.place));

/** Who is asked: the groups first, then the people by name. */
const readAsked = (db: Database, id: number) =>
	db
		.select({
			group: testAsk.role,
			person: { id: person.id, username: person.username, photo: person.photoId }
		})
		.from(testAsk)
		.leftJoin(person, eq(person.id, testAsk.personId))
		.where(eq(testAsk.testId, id))
		.orderBy(sql`${testAsk.role} desc nulls last`, asc(person.username));

/** What several people say together: a failure needs a look, and otherwise one who passed is enough. */
function verdictOf(said: Verdict[]): Verdict | undefined {
	return (['failed', 'passed', 'blocked'] as const).find((one) => said.includes(one));
}

/** The page of a test, for someone who may see it. */
export async function readTest(
	db: Database,
	id: number,
	who: Bencher
): Promise<TestPage | undefined> {
	const closer = alias(person, 'closer');
	const [found] = await db
		.select({
			test,
			author: person.username,
			closedBy: closer.username,
			task: { id: task.id, title: task.title, column: task.column },
			post: linked,
			asksThem: asksFor(who),
			good: isGood
		})
		.from(test)
		.leftJoin(person, eq(person.id, test.authorId))
		.leftJoin(closer, eq(closer.id, test.closedBy))
		.leftJoin(task, and(eq(task.id, test.taskId), isNull(task.removedAt)))
		.leftJoin(post, and(eq(post.id, test.postId), isShown))
		.where(and(eq(test.id, id), isThere, isSeen(who)));
	if (!found) return undefined;
	const [steps, asked, said] = await Promise.all([
		readSteps(db, id),
		readAsked(db, id),
		db
			.select({ answer: testAnswer, by: person.username, photo: person.photoId })
			.from(testAnswer)
			.leftJoin(person, eq(person.id, testAnswer.personId))
			.where(eq(testAnswer.testId, id))
			.orderBy(desc(testAnswer.answeredAt), desc(testAnswer.id))
	]);
	const ids = said.map(({ answer }) => answer.id);
	const pictures = ids.length ? await readPictureRows(db, inArray(picture.testAnswerId, ids)) : [];
	const { title, build, link, due, pull, createdAt, stepsAt, closedAt } = found.test;
	const counts = said.map(({ answer }) => answer).filter((one) => one.answeredAt >= stepsAt);
	return {
		id,
		title,
		steps,
		version: stepsAt.toISOString(),
		build,
		link,
		due,
		pull,
		author: found.author,
		createdAt,
		closed: closedAt ? { by: found.closedBy, at: closedAt } : undefined,
		task: can(who, 'tasks') ? (found.task ?? undefined) : undefined,
		post: found.post ?? undefined,
		asked: asked.flatMap(({ group, person }): Asked[] => {
			const verdict = verdictOf(
				counts
					.filter((one) => (group ? one.role === group : one.personId === person?.id))
					.map((one) => one.verdict)
			);
			if (group) return [{ group, verdict }];
			return person ? [{ person, verdict }] : [];
		}),
		answers: said.map(({ answer: { id, verdict, personId, body, answeredAt }, by, photo }) => ({
			id,
			verdict,
			by,
			photo,
			mine: personId === who.id,
			written: readWritten(body),
			typed: personId === who.id ? body : '',
			pictures: pictures.filter((one) => one.testAnswerId === id),
			at: answeredAt,
			earlier: answeredAt < stepsAt
		})),
		mayAnswer: !closedAt && (found.asksThem || who.role === 'qa'),
		good: found.good
	};
}

/** What someone wrote for a test, once it was read: src/lib/server/test-form.ts. */
export interface TestText {
	title: string;
	steps: TestStep[];
	build: string | null;
	link: string | null;
	due: string | null;
	/** Left as it is when whoever changes the test does not manage tasks. */
	taskId?: number | null;
	postId: number | null;
	groups: TestGroup[];
	/** Their ids. */
	people: string[];
}

const writeSteps = (step: Database, testId: number, steps: TestStep[]) =>
	step.insert(testStep).values(steps.map((one, place) => ({ testId, place, ...one })));

/** Asks these ones and nobody else. Whoever was asked already is not asked again. */
async function askThem(
	step: Database,
	testId: number,
	{ groups, people }: Pick<TestText, 'groups' | 'people'>,
	now: Date
): Promise<void> {
	const stay = or(
		groups.length ? inArray(testAsk.role, groups) : undefined,
		people.length ? inArray(testAsk.personId, people) : undefined
	);
	await step.delete(testAsk).where(and(eq(testAsk.testId, testId), sql`(${stay}) is not true`));
	const asked = [...groups.map((role) => ({ role })), ...people.map((personId) => ({ personId }))];
	await step
		.insert(testAsk)
		.values(asked.map((one) => ({ testId, createdAt: now, ...one })))
		.onConflictDoNothing();
}

/** Writes a test down and asks for it. Gives its number. */
export async function addTest(
	db: Database,
	by: { id: string },
	{ steps, groups, people, ...text }: TestText,
	pull?: number,
	now = new Date()
): Promise<number> {
	return db.transaction(async (step) => {
		const [made] = await step
			.insert(test)
			.values({ ...text, pull, authorId: by.id, createdAt: now, stepsAt: now })
			.returning({ id: test.id });
		if (!made) throw new Error('The database kept no test');
		await writeSteps(step, made.id, steps);
		await askThem(step, made.id, { groups, people }, now);
		return made.id;
	});
}

/** One change at a time on a test: the second one waits for the first. */
async function lockTest(step: Database, id: number) {
	const [found] = await step
		.select()
		.from(test)
		.where(and(eq(test.id, id), isThere))
		.for('update');
	return found;
}

/**
 * Changes a test that is open. Nothing of someone else's is ever lost: "changed" keeps theirs. Other
 * steps make the answers that are there old: whoever gave them is asked again.
 */
export async function editTest(
	db: Database,
	id: number,
	{ steps, groups, people, ...text }: TestText,
	version: string,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		const found = await lockTest(step, id);
		if (!found) return 'gone';
		if (found.closedAt || versionOf(found) !== version) return 'changed';
		const same = JSON.stringify(await readSteps(step, id)) === JSON.stringify(steps);
		if (!same) {
			await step.delete(testStep).where(eq(testStep.testId, id));
			await writeSteps(step, id, steps);
		}
		await askThem(step, id, { groups, people }, now);
		await step
			.update(test)
			.set({ ...text, editedAt: now, ...(!same && { stepsAt: now }) })
			.where(eq(test.id, id));
		return 'done';
	});
}

/** Closes a test: nobody is asked any more, and what they answered stays. Or opens it again. */
export async function closeTest(
	db: Database,
	by: { id: string },
	id: number,
	wanted: boolean,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(test)
		.set(wanted ? { closedAt: now, closedBy: by.id } : { closedAt: null, closedBy: null })
		.where(and(eq(test.id, id), isThere, wanted ? isNull(test.closedAt) : isNotNull(test.closedAt)))
		.returning({ id: test.id });
	return done.length > 0;
}

/** Takes a test away from everyone. Only the activity log still has its title. */
export async function removeTest(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(test)
		.set({ removedAt: now, removedBy: by.id })
		.where(and(eq(test.id, id), isThere))
		.returning({ id: test.id });
	return done.length > 0;
}

/** What this person removed a moment ago, and can still put back. */
const justRemoved = (me: string, id: number, now: Date) =>
	and(
		eq(test.id, id),
		eq(test.removedBy, me),
		gt(test.removedAt, new Date(now.getTime() - UNDO_LASTS))
	);

export async function readRemovedTest(
	db: Database,
	me: string,
	id: number,
	now = new Date()
): Promise<{ id: number; title: string } | undefined> {
	const [found] = await db
		.select({ id: test.id, title: test.title })
		.from(test)
		.where(justRemoved(me, id, now));
	return found;
}

/** Undo. False when it is too late, or when someone else removed it. */
export async function putTestBack(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(test)
		.set({ removedAt: null, removedBy: null })
		.where(justRemoved(by.id, id, now))
		.returning({ id: test.id });
	return done.length > 0;
}

export interface Answering {
	verdict: Verdict;
	body: string;
	pictures: SentPictures;
	/** The steps they tried. */
	version: string;
}

/** Keeps what someone found. One answer each: another one takes its place. */
export async function answerTest(
	db: Database,
	who: Bencher,
	id: number,
	{ verdict, body, pictures, version }: Answering,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		const found = await lockTest(step, id);
		const [seen] = await step
			.select({ asksThem: asksFor(who) })
			.from(test)
			.leftJoin(person, eq(person.id, test.authorId))
			.where(and(eq(test.id, id), isSeen(who)));
		if (!found || !seen) return 'gone';
		if (!seen.asksThem && who.role !== 'qa') return 'not-theirs';
		if (found.closedAt || found.stepsAt.toISOString() !== version) return 'changed';
		const mine = and(eq(testAnswer.testId, id), eq(testAnswer.personId, who.id));
		const [before] = await step.select().from(testAnswer).where(mine);
		const says = { verdict, body, role: who.role, answeredAt: now };
		if (!before) {
			const [made] = await step
				.insert(testAnswer)
				.values({ testId: id, personId: who.id, ...says })
				.returning({ id: testAnswer.id });
			if (made) await changePictures(step, { testAnswerId: made.id }, pictures);
			return 'done';
		}
		const changed = await changePictures(step, { testAnswerId: before.id }, pictures);
		const same = before.verdict === verdict && before.body === body && !changed;
		// The same again says nothing new, unless the steps are other ones.
		if (!same || before.answeredAt < found.stepsAt) {
			await step.update(testAnswer).set(says).where(mine);
		}
		return 'done';
	});
}

/** A picture of an answer: for whoever sees the test, and for whoever sent it. */
export async function readTestPicture(
	db: Database,
	id: string,
	size: PictureSize,
	who: Bencher
): Promise<Uint8Array | undefined> {
	const [found] = await db
		.select({ file: picture[size] })
		.from(picture)
		.innerJoin(testAnswer, eq(testAnswer.id, picture.testAnswerId))
		.innerJoin(test, eq(test.id, testAnswer.testId))
		.where(
			and(
				eq(picture.id, id),
				isThere,
				seesAllTests(who) ? undefined : or(asksFor(who), eq(testAnswer.personId, who.id))
			)
		);
	return found?.file;
}

/** The testers and the QA team, and those that were asked by their name. */
export async function readAskable(db: Database, asked: string[] = []): Promise<Askable[]> {
	return db
		.select({ id: person.id, username: person.username, role: person.role })
		.from(person)
		.where(
			or(
				inArray(person.role, [...TEST_GROUPS]),
				asked.length > 0 ? inArray(person.id, asked) : undefined
			)
		)
		.orderBy(asc(person.username), asc(person.id));
}

/** A test as its form shows it, to change it. Nothing when it is closed. */
export async function readTestDraft(
	db: Database,
	id: number,
	who: Bencher
): Promise<{ title: string; draft: TestDraft; version: string } | undefined> {
	const [found, [row]] = await Promise.all([
		readTest(db, id, who),
		db.select({ editedAt: test.editedAt }).from(test).where(eq(test.id, id))
	]);
	if (!found || !row || found.closed) return undefined;
	const { title, steps, build, link, due, task, post, asked } = found;
	return {
		title,
		version: versionOf(row),
		draft: {
			title,
			steps,
			build: build ?? '',
			link: link ?? '',
			due: due ?? '',
			task: task ? String(task.id) : '',
			post: post ? String(post.id) : '',
			groups: asked.flatMap((one) => ('group' in one ? [one.group] : [])),
			people: asked.flatMap((one) => ('person' in one ? [one.person.id] : [])),
			others: ''
		}
	};
}

/** What a problem starts from when a test failed: its steps, and what they said of it. */
export async function readFailed(
	db: Database,
	id: number,
	who: Bencher
): Promise<{ steps: string; body: string } | undefined> {
	const found = await readTest(db, id, who);
	if (!found) return undefined;
	const mine = found.answers.find((one) => one.mine);
	return {
		steps: found.steps
			.map(({ text }, place) => `${String(place + 1)}. ${text}`)
			.join('\n')
			.slice(0, LONGEST_MORE),
		body: mine?.typed ?? ''
	};
}

/** The tests someone wrote, and what they answered, for them to keep. */
export async function collectTests(db: Database, me: string, site: string) {
	const named = ({ id, title }: { id: number; title: string }) => ({
		title,
		address: `${site}/tests/${String(id)}`
	});
	const [wrote, answered] = await Promise.all([
		db
			.select()
			.from(test)
			.where(and(eq(test.authorId, me), isThere))
			.orderBy(asc(test.id)),
		db
			.select({ answer: testAnswer, about: { id: test.id, title: test.title } })
			.from(testAnswer)
			.innerJoin(test, eq(test.id, testAnswer.testId))
			.where(and(eq(testAnswer.personId, me), isThere))
			.orderBy(asc(testAnswer.id))
	]);
	const [tests, answers] = [wrote.map(({ id }) => id), answered.map(({ answer }) => answer.id)];
	const [steps, pictures] = await Promise.all([
		tests.length
			? db
					.select()
					.from(testStep)
					.where(inArray(testStep.testId, tests))
					.orderBy(asc(testStep.testId), asc(testStep.place))
			: [],
		answers.length ? readPictureRows(db, inArray(picture.testAnswerId, answers)) : []
	]);
	return {
		tests: wrote.map(({ id, title, build, link, due, createdAt }) => ({
			...named({ id, title }),
			writtenOn: createdAt,
			build,
			link,
			due,
			steps: steps.filter((one) => one.testId === id).map(({ text, expect }) => ({ text, expect }))
		})),
		answersToTests: answered.map(({ about, answer: { id, verdict, body, answeredAt } }) => ({
			on: named(about),
			answeredOn: answeredAt,
			answer: verdict,
			body,
			pictures: pictures
				.filter((one) => one.testAnswerId === id)
				.map((one) => `${site}/pictures/${one.id}/large`)
		}))
	};
}
