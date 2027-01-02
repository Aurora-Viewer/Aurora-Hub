import type { Column, Priority } from '../../tasks.ts';
import type { Database } from './index.ts';
import {
	epic,
	epicItem,
	epicLabel,
	label,
	post,
	task,
	taskComment,
	taskLabel,
	taskLink,
	taskStep,
	work
} from './schema.ts';

// Made-up work of the team, beside the made-up posts: made-up.ts. Like them, none of it is real.

interface MadeUpTask {
	title: string;
	body?: string;
	column: Column;
	priority?: Priority;
	labels?: string[];
	/** Someone of the team does it. */
	held?: boolean;
	/** The team highlighted it, and why. */
	matters?: string;
	/** The title of the post it is for. */
	post?: string;
	epic?: string;
	said?: string[];
	/** The titles of the tasks it goes with, written before it. */
	related?: string[];
}

const SHADOWS = 'Shadows that hold everywhere';
const CHAT = 'A calmer chat window';

const EPICS = [
	{
		title: SHADOWS,
		goal: 'Shadows and water look right in every region, without slowing anything down.',
		release: '1.0',
		labels: ['render'],
		posts: ['Water looks pixelated far away', 'Mesh hair flickers in water reflections']
	},
	{
		title: CHAT,
		goal: 'One window for every conversation, that people can read from across the room.',
		release: '0.9.18',
		labels: ['chat', 'ui'],
		posts: ['Bigger text option for chat and IMs', 'Group chat opens in a new window every time']
	}
];

// The oldest first.
const TASKS: MadeUpTask[] = [
	{
		title: 'Remember the size of the chat window',
		column: 'done',
		labels: ['chat', 'fix'],
		epic: CHAT
	},
	{
		title: 'Draw far shadows only every second frame',
		body: 'Nobody sees the difference at that distance, and it saves a fifth of the time.',
		column: 'done',
		labels: ['performance', 'render'],
		held: true,
		epic: SHADOWS
	},
	{ title: 'Write down how to build the viewer on Linux', column: 'done', labels: ['docs'] },
	{ title: 'Try the old renderer again on small laptops', column: 'cancelled', labels: ['render'] },
	{
		title: 'Look at how other viewers order the friends list',
		column: 'backlog',
		labels: ['ui']
	},
	{
		title: 'Measure how long the first login takes',
		column: 'backlog',
		priority: 'low',
		labels: ['performance', 'network']
	},
	{
		title: 'Ask translators about the new camera window',
		column: 'backlog',
		labels: ['docs']
	},
	{
		title: 'Tidy up the settings nobody uses any more',
		body: 'Four switches of the graphics page have done nothing since the new renderer.',
		column: 'backlog',
		labels: ['ui']
	},
	{
		title: 'Let people choose the font of the chat',
		column: 'todo',
		priority: 'medium',
		labels: ['chat', 'feature'],
		epic: CHAT
	},
	{
		title: 'Shadows of trees blink when the wind blows',
		body: 'It comes from the leaves: they move after the shadow is drawn.',
		column: 'todo',
		priority: 'high',
		labels: ['fix', 'render'],
		epic: SHADOWS
	},
	{
		title: 'Keep the sound going while the window is moved',
		column: 'todo',
		labels: ['audio-voice', 'fix']
	},
	{
		title: 'Keep shadows when the camera turns quickly',
		body: 'We have it here too, with the camera on a **joystick**.\n\n1. Stand near the wall of a big building.\n2. Turn fast.\n\nThe shadow of the wall goes away for a moment.',
		column: 'doing',
		priority: 'urgent',
		labels: ['fix', 'render'],
		held: true,
		matters: 'It is the first thing people see on a video.',
		post: 'Shadows disappear when I turn the camera quickly',
		epic: SHADOWS,
		said: [
			'The part of the world behind the camera is thrown away too early.',
			'Keeping it for three more frames is enough. Trying that now.'
		],
		related: [
			'Shadows of trees blink when the wind blows',
			'Draw far shadows only every second frame'
		]
	},
	{
		title: 'Put group chats in tabs of the same window',
		column: 'doing',
		labels: ['chat', 'feature'],
		post: 'Group chat opens in a new window every time',
		epic: CHAT
	},
	{
		title: 'Load big inventory folders in small steps',
		column: 'check',
		priority: 'high',
		labels: ['inventory', 'performance'],
		held: true,
		post: 'Inventory window freezes for a few seconds when opening a big folder',
		said: ['On a made-up folder of 20,000 items, it answers at once.']
	},
	{
		title: 'Voices come from the right place again after a teleport',
		column: 'check',
		labels: ['audio-voice']
	}
];

/** The way of a task to its column. */
const WAYS: Record<Column, Column[]> = {
	backlog: ['backlog'],
	todo: ['backlog', 'todo'],
	doing: ['backlog', 'todo', 'doing'],
	check: ['backlog', 'doing', 'check'],
	done: ['backlog', 'doing', 'check', 'done'],
	cancelled: ['backlog', 'cancelled']
};

const HOUR = 3_600_000;

/** `by` wrote all of it. */
export async function addMadeUpTasks(step: Database, by: string, now: number): Promise<void> {
	const [labels, posts] = await Promise.all([
		step.select({ id: label.id, name: label.name }).from(label),
		step.select({ id: post.id, title: post.title }).from(post)
	]);
	const labelsOf = (names: string[] = []) => labels.filter(({ name }) => names.includes(name));
	const postOf = (title: string | undefined) => posts.find((one) => one.title === title)?.id;
	const at = (hours: number) => new Date(now - hours * HOUR);

	const epics = new Map<string, number>();
	for (const { title, goal, release, labels: names, posts: titles } of EPICS) {
		const [made] = await step
			.insert(epic)
			.values({ title, goal, release, ownerId: by, authorId: by, createdAt: at(30 * 24) })
			.returning({ id: epic.id });
		const epicId = made?.id ?? 0;
		epics.set(title, epicId);
		await step.insert(epicLabel).values(labelsOf(names).map(({ id }) => ({ epicId, labelId: id })));
		await step.insert(epicItem).values(titles.map((one) => ({ epicId, postId: postOf(one) })));
	}

	const numbers = new Map<string, number>();
	for (const [index, made] of TASKS.entries()) {
		const age = (TASKS.length - index) * 30;
		const { title, body, column, priority } = made;
		const values = { title, body, column, priority, postId: postOf(made.post), authorId: by };
		const [added] = await step
			.insert(task)
			.values({ ...values, createdAt: at(age) })
			.returning({ id: task.id });
		const taskId = added?.id ?? 0;
		numbers.set(title, taskId);
		for (const other of made.related ?? [])
			await step.insert(taskLink).values({ oneId: numbers.get(other) ?? 0, otherId: taskId });
		const way = WAYS[column];
		await step.insert(taskStep).values(
			way.map((one, turn) => ({
				taskId,
				column: one,
				personId: by,
				createdAt: at(age - (turn * age) / way.length)
			}))
		);
		const names = labelsOf(made.labels);
		if (names.length > 0)
			await step.insert(taskLabel).values(names.map(({ id }) => ({ taskId, labelId: id })));
		const epicId = epics.get(made.epic ?? '');
		if (epicId) await step.insert(epicItem).values({ epicId, taskId });
		const lately = { taskId, personId: by, createdAt: at(age / 2) };
		if (made.held) await step.insert(work).values({ ...lately, what: 'taken', aboutId: by });
		if (made.matters)
			await step.insert(work).values({ ...lately, what: 'highlighted', why: made.matters });
		for (const [turn, said] of (made.said ?? []).entries())
			await step
				.insert(taskComment)
				.values({ taskId, authorId: by, body: said, createdAt: at(age / 3 - turn * 2) });
	}
}
