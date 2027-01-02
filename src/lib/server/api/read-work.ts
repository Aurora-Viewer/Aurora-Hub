import { asc, eq, inArray } from 'drizzle-orm';
import { MOST_ROWS_IN_BELL } from '../../bell.ts';
import { LONGEST_SEARCH } from '../../board.ts';
import { callCrash, type CrashRow } from '../../crashes.ts';
import { en } from '../../i18n/en.ts';
import { can } from '../../roles.ts';
import { COLUMNS, type TaskRow } from '../../tasks.ts';
import type { WorkRow } from '../../work.ts';
import { readCrashes } from '../crashes/groups.ts';
import type { Database } from '../db/index.ts';
import { task, taskComment, testAnswer } from '../db/schema.ts';
import { readEpic, readEpics } from '../epics.ts';
import { readIssue } from '../github/issues.ts';
import { readLabels } from '../labels.ts';
import { readRelated, readRelatedNumbers } from '../related.ts';
import { readTaskNews } from '../task-news.ts';
import { readTask, readTaskList, readTaskPart } from '../tasks.ts';
import { readClosedTests, readTest, readTests, readTestsFor } from '../tests.ts';
import { asTaker, readMyWork } from '../work.ts';
import { Refused } from './refused.ts';
import {
	crashAt,
	epicAt,
	nameEpic,
	nameLinked,
	namePost,
	nameTask,
	showNews,
	showTask,
	taskAt,
	testAt
} from './shapes.ts';
import { GO_THROUGH, MOST_AT_ONCE } from './takes.ts';
import { tool, type Desk } from './tool.ts';

// What an agent reads of the team's work. Everyone signed in reads the tasks, the epics and the groups
// of crashes, as SPEC.md says. Who holds something, what the team says about it, the reports of a crash
// and the tests stay in the team.

const showWork = (site: string, row: WorkRow) =>
	row.kind === 'task'
		? { task: row.id, ...showTask(site, row, true), number: undefined }
		: {
				post: row.id,
				...namePost(site, row),
				number: undefined,
				holder: row.holder?.username ?? null,
				important: row.highlight ? (row.highlight.why ?? true) : undefined,
				issue: row.issue?.address
			};

const myWork = tool({
	name: 'my_work',
	title: 'Who you work for, and what is on their plate',
	about:
		'Whom this token belongs to, what it may do, and until when. For the team, also what its owner holds, what nobody holds yet, and what is new on their tasks: reading it here leaves it new for them. Read it first.',
	method: 'GET',
	path: '/me',
	takes: {},
	run: async ({ db, site, agent }) => {
		const { person, writes, endsAt } = agent;
		// Of the bell, the tasks alone: what is private never leaves the hub this way.
		const [work, news] = can(person, 'tasks')
			? await Promise.all([readMyWork(db, await asTaker(db, person), 30), readTaskNews(db, person)])
			: [];
		return {
			owner: person.username,
			role: person.role,
			agent: person.via,
			access: writes ? 'read and write' : 'read only',
			until: endsAt,
			holds: work?.mine?.map((row) => showWork(site, row)),
			free: work?.free?.rows.map((row) => showWork(site, row)),
			news: news?.slice(0, MOST_ROWS_IN_BELL).map((one) => showNews(site, one))
		};
	}
});

/** What the team typed in these tasks, by their numbers. */
async function readTexts(db: Database, tasks: TaskRow[]): Promise<Map<number, string>> {
	if (tasks.length === 0) return new Map();
	const ids = tasks.map(({ id }) => id);
	const found = await db
		.select({ id: task.id, body: task.body })
		.from(task)
		.where(inArray(task.id, ids));
	return new Map(found.map(({ id, body }) => [id, body]));
}

const listTasks = tool({
	name: 'list_tasks',
	title: 'List the tasks of the team',
	about:
		"The team's own list of work, by column: doing, check (waits for a check on the grid), todo, backlog, done, cancelled. What matters most comes first. With 'after', it gives all of them in one list, part by part, each with the numbers of those it goes with.",
	method: 'GET',
	path: '/tasks',
	takes: {
		text: { is: 'text', most: LONGEST_SEARCH, about: 'Words of the title or the text.' },
		column: { is: 'choice', of: COLUMNS, about: 'Only the tasks that are there.' },
		mine: { is: 'yes-no', about: 'Only those the owner of the token holds.' },
		epic: { is: 'number', about: 'Only those of this epic. It has the place of the two above.' },
		rows: { is: 'number', most: MOST_AT_ONCE, about: 'How many, 50 without it.' },
		...GO_THROUGH
	},
	run: async (
		{ db, site, agent: { person } },
		{ text = '', column, mine, epic, rows = 50, after, texts = false }
	) => {
		const team = can(person, 'tasks');
		const only = epic ? `epic-${String(epic)}` : mine ? 'me' : (column ?? '');
		const show = async (found: TaskRow[], withRelated = false) => {
			const [typed, related] = await Promise.all([
				texts ? readTexts(db, found) : undefined,
				withRelated
					? readRelatedNumbers(
							db,
							found.map(({ id }) => id)
						)
					: undefined
			]);
			return found.map((one) => ({
				...showTask(site, one, team),
				related: related?.get(one.id),
				text: typed?.get(one.id)
			}));
		};
		if (after !== undefined) {
			const place = { text, only, column: mine ? column : undefined, after, rows };
			const { rows: part, next, total } = await readTaskPart(db, person.id, place);
			return { total, tasks: await show(part, true), next };
		}
		const { groups, more } = await readTaskList(db, person.id, { text, only, rows });
		const kept = mine && column ? groups.filter((one) => one.column === column) : groups;
		return {
			columns: await Promise.all(
				kept.map(async ({ column, total, rows: found }) => ({
					column,
					total,
					tasks: await show(found)
				}))
			),
			more
		};
	}
});

async function showWholeTask({ db, site, agent: { person }, now }: Desk, id: number) {
	const team = can(person, 'tasks');
	const found = await readTask(db, id, person, now);
	if (!found) throw new Refused(404, `There is no task with the number ${String(id)}.`);
	const [related, said, tests, issue] = await Promise.all([
		readRelated(db, id),
		team
			? db
					.select({ id: taskComment.id, body: taskComment.body })
					.from(taskComment)
					.where(eq(taskComment.taskId, id))
					.orderBy(asc(taskComment.id))
			: [],
		readTestsFor(db, person, { task: id }),
		readIssue(db, { task: id }, person, now)
	]);
	const typed = new Map(said.map((one) => [one.id, one.body]));
	return {
		...showTask(site, found, team),
		issue: issue?.address ?? undefined,
		text: found.typed,
		// What edit_task wants to know: which text you read.
		version: team ? found.version : undefined,
		writtenAt: found.createdAt,
		post: nameLinked(site, found.post),
		related: related.length ? related.map((one) => nameTask(site, one)) : undefined,
		by: team ? found.author : undefined,
		pictures: team && found.pictures.length ? found.pictures.length : undefined,
		comments: team
			? found.said
					.filter((one) => !one.removed)
					.map((one) => ({
						by: one.author,
						agent: one.via ?? undefined,
						at: one.createdAt,
						text: typed.get(one.id) ?? '',
						pictures: one.pictures.length || undefined
					}))
			: undefined,
		history: team
			? found.history.map(({ what, by, via, at, ...more }) => ({
					at,
					what,
					by,
					agent: via ?? undefined,
					column: 'column' in more ? more.column : undefined,
					who: 'username' in more ? more.username : undefined
				}))
			: undefined,
		tests: tests.length
			? tests.map((one) => ({ number: one.id, title: one.title, address: testAt(site, one.id) }))
			: undefined
	};
}

const readOneTask = tool({
	name: 'read_task',
	title: 'Read a task',
	about:
		'One task with its text, its labels, its epic, the tasks it goes with and the problem or idea it is for. For the team, also who holds it, what was said and what happened to it. Its pictures are on its page.',
	method: 'GET',
	path: '/tasks/{task}',
	takes: { task: { is: 'number', needed: true, about: 'Its number, the one in its address.' } },
	run: (desk, { task: id }) => showWholeTask(desk, id)
});

const listEpics = tool({
	name: 'list_epics',
	title: 'List the epics',
	about: 'The epics group tasks, problems and ideas that go together. Each one with how far it is.',
	method: 'GET',
	path: '/epics',
	takes: { closed: { is: 'yes-no', about: 'Those that are closed, and not the others.' } },
	run: async ({ db, site, agent: { person } }, { closed = false }) => {
		const team = can(person, 'tasks');
		const found = await readEpics(db, closed);
		return {
			epics: found.map((one) => ({
				...nameEpic(site, one),
				release: one.release ?? undefined,
				labels: one.labels,
				done: one.done,
				total: one.total,
				closedAt: one.closedAt ?? undefined,
				...(team && {
					owner: one.owner?.username ?? null,
					important: one.highlight ? (one.highlight.why ?? true) : undefined
				})
			}))
		};
	}
});

const readOneEpic = tool({
	name: 'read_epic',
	title: 'Read an epic',
	about: 'One epic with its goal and everything in it, what is left first.',
	method: 'GET',
	path: '/epics/{epic}',
	takes: { epic: { is: 'number', needed: true, about: 'Its number, the one in its address.' } },
	run: async ({ db, site, agent: { person } }, { epic: id }) => {
		const team = can(person, 'tasks');
		const found = await readEpic(db, id);
		if (!found) throw new Refused(404, `There is no epic with the number ${String(id)}.`);
		return {
			number: id,
			title: found.title,
			goal: found.goal,
			release: found.release ?? undefined,
			labels: found.labels,
			done: found.done,
			total: found.total,
			closedAt: found.closedAt ?? undefined,
			owner: team ? (found.owner?.username ?? null) : undefined,
			items: found.items.map((one) => ({
				...(one.of === 'task'
					? { task: one.id, title: one.title, column: one.column, address: taskAt(site, one.id) }
					: { post: one.id, ...namePost(site, one), number: undefined }),
				over: one.over,
				holder: team ? (one.holder ?? null) : undefined
			})),
			address: epicAt(site, id)
		};
	}
});

const listLabels = tool({
	name: 'list_labels',
	title: 'List the labels',
	about:
		'The labels of the hub, the same as on GitHub. Those with "kind" say what sort of work it is, the others which part of Aurora.',
	method: 'GET',
	path: '/labels',
	takes: {},
	run: async ({ db }) => ({
		labels: (await readLabels(db)).map(({ name, isKind }) => ({ name, kind: isKind }))
	})
});

const showCrash = (site: string, one: CrashRow) => ({
	number: one.id,
	name: callCrash(en.crashes.kinds, one),
	kind: one.kind,
	where: one.place ?? undefined,
	reports: one.reports,
	versions: one.versions,
	firstAt: one.firstAt,
	lastAt: one.lastAt,
	// "back" is a crash that came again in a version that has its fix.
	state: one.state.is,
	fixedIn: 'version' in one.state ? one.state.version : undefined,
	problem: nameLinked(site, one.linked),
	address: crashAt(site, one.id)
});

const listCrashes = tool({
	name: 'list_crashes',
	title: 'List the groups of crashes',
	about:
		'The crashes of the viewer. Reports of the same crash are one group. Those with the most reports come first, with where each one stands and the problem it is about.',
	method: 'GET',
	path: '/crashes',
	takes: {
		text: { is: 'text', most: LONGEST_SEARCH, about: 'Words of its name or of its signature.' },
		version: { is: 'text', most: 40, about: 'Only reports of this version, like 0.9.16.' },
		rows: { is: 'number', most: 100, about: 'How many, 20 without it.' }
	},
	run: async ({ db, site, agent: { person }, now }, { text = '', version = '', rows = 20 }) => {
		const place = { text, version, rows };
		const found = await readCrashes(db, person.id, place, en.crashes.kinds, now);
		return {
			reports: found.all.reports,
			groups: found.all.groups,
			crashes: found.rows.map((one) => showCrash(site, one)),
			more: found.more
		};
	}
});

const readOneCrash = tool({
	name: 'read_crash',
	title: 'Read a group of crashes',
	about:
		'One group with its signature and how many reports came from each version, graphics card and system. For who works on crashes, also what the reports have in common and the newest ones.',
	method: 'GET',
	path: '/crashes/{crash}',
	takes: { crash: { is: 'number', needed: true, about: 'Its number, the one in its address.' } },
	run: async ({ db, site, agent: { person }, now }, { crash: group }) => {
		const place = { text: '', version: '', rows: 1, group };
		const { open, rows } = await readCrashes(db, person.id, place, en.crashes.kinds, now);
		const row = rows.find(({ id }) => id === group);
		if (!open || !row) {
			throw new Refused(404, `There is no group of crashes with the number ${String(group)}.`);
		}
		return {
			...showCrash(site, row),
			signature: open.keys,
			sureItIsOne: open.whole,
			byVersion: open.charts.version,
			byCard: open.charts.vendor,
			bySystem: open.charts.system,
			...(can(person, 'crashes') && {
				theAiThinks: open.says ?? undefined,
				inCommon: open.common,
				newest: open.newest.map(({ at, version, system, card, stack, details }) => ({
					at,
					version,
					system,
					card,
					stack,
					details
				}))
			})
		};
	}
});

const listTests = tool({
	name: 'list_tests',
	title: 'List the tests',
	about:
		'What testers and the QA team have to try in the viewer, and how it goes: first those that wait for the owner of the token.',
	method: 'GET',
	path: '/tests',
	takes: { closed: { is: 'yes-no', about: 'Those that are closed, and not the others.' } },
	right: 'test-bench',
	run: async ({ db, site, agent: { person } }, { closed = false }) => {
		const { forThem, others } = closed
			? { forThem: [], others: await readClosedTests(db, person) }
			: await readTests(db, person);
		const waiting = new Set(forThem.map(({ id }) => id));
		return {
			tests: [...forThem, ...others].map((one) => ({
				number: one.id,
				title: one.title,
				waitsForYou: waiting.has(one.id) || undefined,
				build: one.build ?? undefined,
				by: one.due ?? undefined,
				passed: one.passed,
				failed: one.failed,
				couldNotTest: one.blocked,
				noAnswerYet: one.left,
				address: testAt(site, one.id)
			}))
		};
	}
});

const readOneTest = tool({
	name: 'read_test',
	title: 'Read a test',
	about: 'One test with its steps, who was asked, and what they answered.',
	method: 'GET',
	path: '/tests/{test}',
	takes: { test: { is: 'number', needed: true, about: 'Its number, the one in its address.' } },
	right: 'test-bench',
	run: async ({ db, site, agent: { person } }, { test: id }) => {
		const [found, said] = await Promise.all([
			readTest(db, id, person),
			db
				.select({ id: testAnswer.id, body: testAnswer.body })
				.from(testAnswer)
				.where(eq(testAnswer.testId, id))
		]);
		if (!found) throw new Refused(404, `There is no test with the number ${String(id)}.`);
		const typed = new Map(said.map((one) => [one.id, one.body]));
		return {
			number: id,
			title: found.title,
			steps: found.steps.map((one) => ({ do: one.text, expect: one.expect || undefined })),
			build: found.build ?? undefined,
			download: found.link ?? undefined,
			by: found.due ?? undefined,
			writtenBy: found.author,
			task: found.task && {
				number: found.task.id,
				title: found.task.title,
				column: found.task.column,
				address: taskAt(site, found.task.id)
			},
			post: nameLinked(site, found.post),
			asked: found.asked.map((one) => ({
				who: 'group' in one ? one.group : one.person.username,
				answer: one.verdict ?? null
			})),
			answers: found.answers.map((one) => ({
				by: one.by,
				answer: one.verdict,
				text: typed.get(one.id) || undefined,
				pictures: one.pictures.length || undefined,
				at: one.at,
				aboutOlderSteps: one.earlier || undefined
			})),
			everyoneSaysItWorks: found.good,
			closedAt: found.closed?.at,
			address: testAt(site, id)
		};
	}
});

export const readsWork = [
	myWork,
	listTasks,
	readOneTask,
	listEpics,
	readOneEpic,
	listLabels,
	listCrashes,
	readOneCrash,
	listTests,
	readOneTest
];
