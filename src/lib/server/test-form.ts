import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { readTaskNumber, readTitle } from '../address.ts';
import { readTyped } from '../board.ts';
import { typed } from '../form.ts';
import { can } from '../roles.ts';
import {
	LONGEST_BUILD,
	LONGEST_LINK,
	LONGEST_STEP,
	MOST_STEPS,
	NEW_STEP,
	readNames,
	TEST_GROUPS,
	type Bencher,
	type TestDraft,
	type TestWrong
} from '../tests.ts';
import { isWebAddress } from '../writing/markdown.ts';
import type { Database } from './db/index.ts';
import { person, task } from './db/schema.ts';
import { findAbout } from './feed.ts';
import { readUsername } from './sign-in/username.ts';
import type { TestText } from './tests.ts';

// The form a test is written in (src/routes/tests/TestForm.svelte): what was typed, and what is wrong
// with it.

const all = (form: FormData, field: string): string[] =>
	form.getAll(field).filter((one): one is string => typeof one === 'string');

const readLine = (text: string, longest: number) =>
	readTyped(text.replace(/\s+/g, ' ')).slice(0, longest);

/** What is in the fields, as it was typed. */
export function readDraft(form: FormData): TestDraft {
	const expected = all(form, 'expect');
	const chosen = all(form, 'group');
	return {
		title: readTitle(typed(form, 'title')),
		steps: all(form, 'step')
			.slice(0, MOST_STEPS)
			.map((text, place) => ({
				text: readTyped(text).slice(0, LONGEST_STEP),
				expect: readTyped(expected[place] ?? '').slice(0, LONGEST_STEP)
			})),
		build: readLine(typed(form, 'build'), LONGEST_BUILD),
		link: typed(form, 'link').trim(),
		due: typed(form, 'due').trim(),
		task: typed(form, 'task').trim(),
		post: typed(form, 'post').trim(),
		groups: TEST_GROUPS.filter((one) => chosen.includes(one)),
		people: all(form, 'person'),
		others: typed(form, 'others').trim()
	};
}

/** One more step, or one less: what the buttons of the form do without JavaScript. */
export function changeSteps(form: FormData): TestDraft {
	const draft = readDraft(form);
	const gone = typed(form, 'less');
	const steps = gone
		? draft.steps.filter((_, place) => String(place) !== gone)
		: [...draft.steps, NEW_STEP].slice(0, MOST_STEPS);
	return { ...draft, steps: steps.length > 0 ? steps : [NEW_STEP] };
}

const isDay = (text: string) =>
	/^20\d\d-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`));

const isLink = (text: string) =>
	text.length <= LONGEST_LINK && /^https:/i.test(text) && isWebAddress(text);

async function findTask(db: Database, text: string): Promise<number | undefined> {
	const id = readTaskNumber(text);
	if (!id) return undefined;
	const there = await db.$count(task, and(eq(task.id, id), isNull(task.removedAt)));
	return there > 0 ? id : undefined;
}

/** The people whose names were typed, and the names that nobody has here. */
async function findNamed(db: Database, names: string[]) {
	const read = names.map((typed) => ({ typed, name: readUsername(typed) }));
	const known = read.flatMap(({ name }) => ('username' in name ? [name.username] : []));
	// Someone may have had this name before: the last one to come has it now.
	const found = known.length
		? await db
				.select({ id: person.id, username: person.username })
				.from(person)
				.where(inArray(person.username, known))
				.orderBy(sql`${person.avatarKey} is null`, desc(person.createdAt))
		: [];
	const each = read.map(({ typed, name }) => ({
		typed,
		id: 'username' in name && found.find((one) => one.username === name.username)?.id
	}));
	return {
		people: each.flatMap(({ id }) => id || []),
		unknown: each.filter(({ id }) => !id).map(({ typed }) => typed)
	};
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Those that were ticked and are still there. */
async function findTicked(db: Database, ids: string[]): Promise<string[]> {
	const some = ids.filter((id) => UUID.test(id));
	if (some.length === 0) return [];
	const found = await db.select({ id: person.id }).from(person).where(inArray(person.id, some));
	return found.map(({ id }) => id);
}

/** What was refused: everything they typed comes back, with what is wrong and the names nobody has. */
export interface TestRefused {
	draft: TestDraft;
	wrong: TestWrong[];
	unknown: string[];
}

/** A test ready to be kept, or everything that is wrong with it. */
export async function readTestForm(
	db: Database,
	who: Bencher,
	form: FormData
): Promise<{ text: TestText } | TestRefused> {
	const draft = readDraft(form);
	const steps = draft.steps.filter(({ text, expect }) => text || expect);
	const mayLink = can(who, 'tasks');
	const [taskId, postId, ticked, named] = await Promise.all([
		draft.task && mayLink ? findTask(db, draft.task) : null,
		draft.post ? findAbout(db, draft.post) : null,
		findTicked(db, draft.people),
		findNamed(db, readNames(draft.others))
	]);
	const people = [...new Set([...ticked, ...named.people])];
	const checks: [TestWrong, boolean][] = [
		['title', !draft.title],
		['steps', steps.length === 0],
		['step', steps.some(({ text }) => !text)],
		['link', !!draft.link && !isLink(draft.link)],
		['due', !!draft.due && !isDay(draft.due)],
		['task', taskId === undefined],
		['post', postId === undefined],
		['others', named.unknown.length > 0],
		['who', draft.groups.length + people.length + named.unknown.length === 0]
	];
	const wrong = checks.filter(([, isWrong]) => isWrong).map(([field]) => field);
	if (wrong.length > 0 || postId === undefined) return { draft, wrong, unknown: named.unknown };
	return {
		text: {
			title: draft.title,
			steps,
			build: draft.build || null,
			link: draft.link || null,
			due: draft.due || null,
			...(mayLink && { taskId }),
			postId,
			groups: draft.groups,
			people
		}
	};
}
