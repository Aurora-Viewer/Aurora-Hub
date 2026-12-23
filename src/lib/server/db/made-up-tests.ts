import { eq } from 'drizzle-orm';
import type { Role } from '../../roles.ts';
import type { TestGroup, TestStep, Verdict } from '../../tests.ts';
import type { Database } from './index.ts';
import { person, post, task, test, testAnswer, testAsk, testStep } from './schema.ts';

// Made-up tests of the viewer, beside the made-up posts: made-up.ts. Like them, none of it is real.

/** Those who write them and try them, with "vesper.oak" of the QA team. */
const TESTERS = {
	'odette.vale': 'manager',
	'bram.ashe': 'tester',
	'ines.moor': 'tester'
} as const satisfies Record<string, Role>;
type Name = keyof typeof TESTERS | 'vesper.oak';

interface MadeUpTest {
	title: string;
	steps: TestStep[];
	build?: string;
	/** In so many days. */
	due?: number;
	/** The titles of what it is for. */
	task?: string;
	post?: string;
	asked: (TestGroup | Name)[];
	/** So many hours ago. */
	ago: number;
	closed?: boolean;
	answers?: { by: Name; verdict: Verdict; body?: string }[];
}

// The oldest first.
const TESTS: MadeUpTest[] = [
	{
		title: 'The snapshot window keeps its size',
		steps: [
			{ text: 'Make the snapshot window bigger, then log out.', expect: '' },
			{ text: 'Log in and open it again.', expect: 'It is as big as you left it.' }
		],
		build: '0.9.16',
		post: 'Snapshot window forgets its size',
		asked: ['qa'],
		ago: 400,
		closed: true,
		answers: [{ by: 'vesper.oak', verdict: 'passed' }]
	},
	{
		title: 'Read the name tags in a crowd',
		steps: [
			{
				text: 'Go where at least 40 people stand together.',
				expect: 'No tag covers another one.'
			},
			{ text: 'Move the camera closer, then away.', expect: 'The tags do not jump.' }
		],
		build: '0.9.17',
		post: 'Name tags overlap in crowded places',
		asked: ['vesper.oak', 'bram.ashe'],
		ago: 120,
		answers: [
			{
				by: 'bram.ashe',
				verdict: 'passed',
				body: 'Tried at a concert with 60 people. Much better!'
			},
			{ by: 'vesper.oak', verdict: 'passed' }
		]
	},
	{
		title: 'Open an inventory folder with thousands of items',
		steps: [
			{
				text: 'Open a folder with more than 5,000 items.',
				expect: 'The first ones show at once, the others follow.'
			},
			{ text: 'Scroll to the end of it.', expect: 'The viewer never stops moving.' }
		],
		build: 'main of today',
		task: 'Load big inventory folders in small steps',
		asked: ['bram.ashe', 'ines.moor', 'vesper.oak'],
		ago: 50,
		answers: [
			{ by: 'bram.ashe', verdict: 'passed', body: 'Smooth from the first to the last.' },
			{
				by: 'ines.moor',
				verdict: 'failed',
				body: 'It stops for about **three seconds** when I reach the end, each time.'
			}
		]
	},
	{
		title: 'Listen to the voices after a teleport',
		steps: [
			{ text: 'Turn voice on and stand beside someone who talks.', expect: '' },
			{
				text: 'Teleport together to another region.',
				expect: 'You hear them again within a few seconds.'
			},
			{
				text: 'Walk around them.',
				expect: 'Their voice comes from where they stand.'
			}
		],
		build: '0.9.18 beta',
		due: 4,
		task: 'Voices come from the right place again after a teleport',
		asked: ['tester', 'qa'],
		ago: 20,
		answers: [
			{
				by: 'vesper.oak',
				verdict: 'blocked',
				body: 'Nobody to talk with today. I try again tomorrow.'
			}
		]
	}
];

const HOUR = 3_600_000;

export async function addMadeUpTests(step: Database, now: number): Promise<void> {
	await step
		.insert(person)
		.values(Object.entries(TESTERS).map(([username, role]) => ({ username, role })));
	const people = await step.select().from(person);
	const someone = (name: Name) => people.find(({ username }) => username === name);
	const at = (ago: number) => new Date(now - ago * HOUR);
	const dayOf = (date: Date) => date.toISOString().slice(0, 10);
	const titled = async (from: typeof post | typeof task, title: string | undefined) => {
		if (!title) return undefined;
		const [found] = await step.select({ id: from.id }).from(from).where(eq(from.title, title));
		return found?.id;
	};
	for (const { title, steps, build, due, ago, answers = [], ...made } of TESTS) {
		const by = someone('odette.vale')?.id;
		const [added] = await step
			.insert(test)
			.values({
				title,
				build,
				due: due ? dayOf(at(-24 * due)) : null,
				taskId: await titled(task, made.task),
				postId: await titled(post, made.post),
				authorId: by,
				createdAt: at(ago),
				stepsAt: at(ago),
				...(made.closed && { closedAt: at(ago / 2), closedBy: by })
			})
			.returning({ id: test.id });
		if (!added) continue;
		const on = { testId: added.id };
		await step.insert(testStep).values(steps.map((one, place) => ({ ...on, place, ...one })));
		await step.insert(testAsk).values(
			made.asked.map((who) => ({
				...on,
				createdAt: at(ago),
				...(who === 'tester' || who === 'qa' ? { role: who } : { personId: someone(who)?.id })
			}))
		);
		if (answers.length === 0) continue;
		await step.insert(testAnswer).values(
			answers.map((one, turn) => ({
				...on,
				personId: someone(one.by)?.id,
				role: someone(one.by)?.role ?? 'tester',
				verdict: one.verdict,
				body: one.body,
				answeredAt: at((ago * (answers.length - turn)) / (answers.length + 1) / 2 + ago / 2)
			}))
		);
	}
}
