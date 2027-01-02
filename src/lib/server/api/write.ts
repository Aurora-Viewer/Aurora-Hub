import { and, eq, isNull } from 'drizzle-orm';
import { readTitle } from '../../address.ts';
import { boardOf, LONGEST_BODY, LONGEST_COMMENT, LONGEST_TITLE, STATUSES } from '../../board.ts';
import { LONGEST_SENTENCES, readVersion } from '../../progress.ts';
import {
	COLUMNS,
	MOST_RELATED,
	MOST_TO_RELATE,
	STARTS,
	type Column,
	type NotRelated
} from '../../tasks.ts';
import { canHold } from '../../work.ts';
import { addComment, isEmpty } from '../comments.ts';
import { decideCrash } from '../crashes/decide.ts';
import type { Database } from '../db/index.ts';
import { task } from '../db/schema.ts';
import { giveTo, takeTask, type Given } from '../giving.ts';
import { readMeans } from '../github/connection.ts';
import { findIssue } from '../github/link.ts';
import { tellGitHubNow } from '../github/tell.ts';
import { hurry } from '../github/watch.ts';
import { readLabels, setLabel } from '../labels.ts';
import { HourlyLimit } from '../limit.ts';
import { addRelated, relateTasks } from '../related.ts';
import { moveTo, postUpdate, startWork } from '../steps.ts';
import { addTaskComment, editTask, linkTask, moveTask, setTaskLabel } from '../tasks.ts';
import { readHolder } from '../work.ts';
import { findPost } from './read-posts.ts';
import { Refused } from './refused.ts';
import { crashAt, postAt, taskAt } from './shapes.ts';
import { tool } from './tool.ts';

// What an agent changes, for someone of the team. Decisions are not here: approving, refusing, giving
// work to someone else, merging, hiding, removing, publishing. A person takes them on the hub. What an
// agent finished in the archive is the one thing it removes: archive.ts beside this one.

/** The comments the agents of one person write under posts: everyone who follows a post hears of them. */
const written = new HourlyLimit(30);

const POST = { is: 'number', needed: true, about: 'The number of the problem or idea.' } as const;
const TASK = { is: 'number', needed: true, about: 'The number of the task.' } as const;
const LABELS = {
	add: { is: 'texts', most: 20, about: 'Names of labels to put on it.' },
	remove: { is: 'texts', most: 20, about: 'Names of labels to take off.' }
} as const;

const gone = (what: string, id: number) =>
	new Refused(404, `There is no ${what} with the number ${String(id)}.`);
const changed = () =>
	new Refused(409, 'Someone changed it since you read it. Read it again, then decide.');
const notTheirs = () =>
	new Refused(403, 'The person you work for may not do that, or it is a decision for the hub.');
const frozen = () =>
	new Refused(409, 'There is a bugfix freeze: only a founder adds a label that lets work start.');

/** GitHub hears of it at once. What it does not take now, it takes a moment later. */
async function tellGitHub(db: Database) {
	await tellGitHubNow(db, await readMeans());
}

const askText = (text: string) => {
	if (isEmpty(text)) throw new Refused(400, '"text" is empty.');
	return text;
};

const commentOnPost = tool({
	name: 'comment_on_post',
	title: 'Comment on a problem or an idea',
	about:
		'Writes a comment that everyone on the hub reads, under the name of the person you work for. Markdown works. With "question", it is a question of the team: it stays on top until an answer helps, in one or two sentences. Use it to ask for a log, a version or the steps.',
	method: 'POST',
	path: '/posts/{post}/comments',
	takes: {
		post: POST,
		text: { is: 'text', most: LONGEST_COMMENT, needed: true, about: 'What to say.' },
		question: { is: 'yes-no', about: 'Ask everyone, as the team.' },
		answers: { is: 'number', about: 'The number of the question it answers.' }
	},
	writes: true,
	run: async ({ db, site, agent: { person } }, { post, text, question = false, answers }) => {
		const about = await findPost(db, post);
		askText(text);
		if (question && text.length > LONGEST_SENTENCES) {
			throw new Refused(
				400,
				`A question has ${String(LONGEST_SENTENCES)} characters at most. Say the rest in a comment.`
			);
		}
		const wait = written.take(person.id);
		if (wait) {
			throw new Refused(
				429,
				'Enough comments for this hour. Say more in each one.',
				wait.minutes * 60
			);
		}
		const asking = { question, answerTo: question ? undefined : answers, via: person.via };
		if (!(await addComment(db, boardOf(about.kind), about.id, person.id, text, [], asking))) {
			throw gone('post', post);
		}
		return { done: question ? 'asked' : 'commented', address: postAt(site, about) };
	}
});

const movePost = tool({
	name: 'move_post',
	title: 'Change the status of a problem or an idea',
	about:
		'Moves a post along: new to review, planned to working to fixed to released, or back. To approve one (review to planned) or to say it is not planned is a decision: a person takes it on the hub.',
	method: 'POST',
	path: '/posts/{post}/status',
	takes: {
		post: POST,
		from: { is: 'choice', of: STATUSES, needed: true, about: 'The status it has, as you read it.' },
		to: {
			is: 'choice',
			of: STATUSES.filter((one) => one !== 'new' && one !== 'declined'),
			needed: true,
			about: 'The status it gets.'
		},
		version: {
			is: 'text',
			most: 40,
			about: 'For "released": the version that has it, like 0.9.17.'
		}
	},
	writes: true,
	right: 'change-posts',
	run: async ({ db, site, agent: { person }, now }, { post, from, to, version }) => {
		const about = await findPost(db, post);
		const releasedIn = to === 'released' ? readVersion(version ?? '') : undefined;
		if (to === 'released' && !releasedIn) {
			throw new Refused(400, '"version" says which version has it, like 0.9.17.');
		}
		const done = await moveTo(
			db,
			boardOf(about.kind),
			about.id,
			person,
			{ from, to, releasedIn },
			now
		);
		if ('refused' in done) {
			if (done.refused === 'gone') throw gone('post', post);
			throw done.refused === 'changed' ? changed() : notTheirs();
		}
		await tellGitHub(db);
		return { done: 'moved', status: to, address: postAt(site, about) };
	}
});

const updatePost = tool({
	name: 'post_update',
	title: 'Say how a problem or an idea is going',
	about:
		'One or two plain sentences on the progress of a post. Everyone who follows it is told, so write for someone who is not a developer, in English.',
	method: 'POST',
	path: '/posts/{post}/updates',
	takes: {
		post: POST,
		text: { is: 'text', most: LONGEST_SENTENCES, needed: true, about: 'How it is going.' }
	},
	writes: true,
	right: 'change-posts',
	run: async ({ db, site, agent: { person }, now }, { post, text }) => {
		const about = await findPost(db, post);
		askText(text);
		if (!(await postUpdate(db, boardOf(about.kind), about.id, person, text, now))) {
			throw gone('post', post);
		}
		return { done: 'told', address: postAt(site, about) };
	}
});

/** The labels with these names. */
async function findLabels(db: Database, add: string[] = [], remove: string[] = []) {
	const all = new Map((await readLabels(db)).map(({ name, id }) => [name, id]));
	const find = (names: string[]) =>
		names.map((name) => {
			const id = all.get(name);
			if (id === undefined) {
				throw new Refused(400, `There is no label "${name}". list_labels has their names.`);
			}
			return id;
		});
	const changes = [
		...find(remove).map((id) => ({ id, wanted: false })),
		...find(add).map((id) => ({ id, wanted: true }))
	];
	if (changes.length === 0) throw new Refused(400, 'Nothing to add and nothing to remove.');
	return changes;
}

const labelPost = tool({
	name: 'label_post',
	title: 'Label a problem or an idea',
	about: 'Puts labels on a post or takes them off. Its issue on GitHub gets the same ones.',
	method: 'POST',
	path: '/posts/{post}/labels',
	takes: { post: POST, ...LABELS },
	writes: true,
	right: 'change-posts',
	run: async ({ db, site, agent: { person }, now }, { post, add, remove }) => {
		const about = await findPost(db, post);
		for (const { id, wanted } of await findLabels(db, add, remove)) {
			const done = await setLabel(db, boardOf(about.kind), about.id, person, id, wanted, now);
			if (done !== 'done') throw done === 'frozen' ? frozen() : gone('post', post);
		}
		await tellGitHub(db);
		return { done: 'labelled', address: postAt(site, about) };
	}
});

const linkPost = tool({
	name: 'link_post_to_issue',
	title: 'Link a problem or an idea to its issue on GitHub',
	about:
		'Ties a post to an open issue that is on GitHub already. From then on, the hub follows the issue and its pull requests. It creates no issue: that is a decision of the team, on the hub.',
	method: 'POST',
	path: '/posts/{post}/issue',
	takes: {
		post: POST,
		issue: { is: 'number', needed: true, about: 'The number of the issue on GitHub.' }
	},
	writes: true,
	right: 'link-github',
	run: async ({ db, site, agent: { person }, now }, { post, issue }) => {
		const about = await findPost(db, post);
		const found = await findIssue(db, await readMeans(), String(issue));
		if ('why' in found) {
			throw new Refused(
				found.status,
				{
					issue: 'There is no open issue with that number on GitHub.',
					taken: 'Something else on the hub has that issue already.',
					away: 'GitHub does not answer. Try again in a few minutes.',
					frozen: 'There is a bugfix freeze.',
					failed: 'The hub is not connected to GitHub.'
				}[found.why]
			);
		}
		const done = await startWork(db, boardOf(about.kind), about.id, person, found, now);
		if ('refused' in done) {
			if (done.refused === 'gone') throw gone('post', post);
			throw done.refused === 'changed'
				? new Refused(409, 'It has an issue already, or it is not planned.')
				: notTheirs();
		}
		// Someone may work on it already.
		hurry();
		return { done: 'linked', address: postAt(site, about) };
	}
});

function askTitle(typed: string) {
	const title = readTitle(typed);
	if (!title) throw new Refused(400, '"title" is empty.');
	return title;
}

const notRelated = (why: NotRelated) =>
	({
		gone: new Refused(404, 'There is no task with one of these numbers.'),
		itself: new Refused(400, 'A task is not related to itself.'),
		many: new Refused(409, `A task has ${String(MOST_RELATED)} related tasks at most.`)
	})[why];

const createTask = tool({
	name: 'create_task',
	title: 'Write a task down',
	about:
		'Adds a task to the backlog of the team. Look with list_tasks first: it may be there. take_task takes it for the person you work for. What is left of another task, or a check on the grid, is a task of its own: say which one it is related to, and put a check in the column check.',
	method: 'POST',
	path: '/tasks',
	takes: {
		title: { is: 'text', most: LONGEST_TITLE, needed: true, about: 'What to do, in one line.' },
		text: { is: 'text', most: LONGEST_BODY, about: 'More about it. Markdown works.' },
		post: { is: 'number', about: 'The problem or idea it is for.' },
		labels: { is: 'texts', most: 20, about: 'Names of labels to put on it.' },
		column: {
			is: 'choice',
			of: STARTS,
			about: 'Where it starts: backlog without it, or check for a check on the grid.'
		},
		related: {
			is: 'numbers',
			most: MOST_TO_RELATE,
			about: 'The numbers of the tasks it goes with.'
		}
	},
	writes: true,
	right: 'tasks',
	run: async (
		{ db, site, agent: { person }, now },
		{ title, text, post, labels = [], column = 'backlog', related = [] }
	) => {
		const named = askTitle(title);
		const about = post ? await findPost(db, post) : undefined;
		const wanted = labels.length ? await findLabels(db, labels) : [];
		const given = { body: text, postId: about?.id, column, to: related };
		const id = await addRelated(db, person, named, given, now);
		if (typeof id !== 'number') throw notRelated(id);
		let left = false;
		for (const { id: label } of wanted) {
			left ||= (await setTaskLabel(db, person, id, label, true, now)) !== 'done';
		}
		return {
			done: 'created',
			task: id,
			column,
			note: left ? 'The bugfix freeze keeps some of its labels off.' : undefined,
			address: taskAt(site, id)
		};
	}
});

/** What came of a change on a task. */
function asked(done: Given, id: number) {
	if (done === 'done') return;
	if (done === 'gone') throw gone('task', id);
	throw done === 'changed' ? changed() : notTheirs();
}

const editOneTask = tool({
	name: 'edit_task',
	title: 'Change the text of a task',
	about:
		'Changes the title, the text or the post of a task. What you leave out stays as it is. A new text takes the place of the whole old one: read_task has it, with its version.',
	method: 'PATCH',
	path: '/tasks/{task}',
	takes: {
		task: TASK,
		version: { is: 'text', most: 40, needed: true, about: 'The "version" read_task gave you.' },
		title: { is: 'text', most: LONGEST_TITLE, about: 'Its new title.' },
		text: { is: 'text', most: LONGEST_BODY, about: 'Its whole new text. Markdown works.' },
		post: { is: 'number', none: true, about: 'The problem or idea it is for, or 0 for none.' }
	},
	writes: true,
	right: 'tasks',
	run: async ({ db, site, now }, { task: id, version, title, text, post }) => {
		const [had] = await db
			.select({ title: task.title, body: task.body, postId: task.postId })
			.from(task)
			.where(and(eq(task.id, id), isNull(task.removedAt)));
		if (!had) throw gone('task', id);
		if (title === undefined && text === undefined && post === undefined) {
			throw new Refused(400, 'Nothing to change: give a "title", a "text" or a "post".');
		}
		const to = post ? (await findPost(db, post)).id : undefined;
		const next = {
			title: title === undefined ? had.title : askTitle(title),
			body: text ?? had.body
		};
		asked(await editTask(db, id, { ...next, version }, now), id);
		if (post !== undefined) {
			asked(await linkTask(db, id, { from: had.postId ?? undefined, to }), id);
		}
		await tellGitHub(db);
		return { done: 'saved', address: taskAt(site, id) };
	}
});

const moveOneTask = tool({
	name: 'move_task',
	title: 'Move a task to another column',
	about:
		'Backlog, todo, doing, check (merged, waits for a check on the grid), done, cancelled. A task that still waits for its check on the grid is not done.',
	method: 'POST',
	path: '/tasks/{task}/column',
	takes: {
		task: TASK,
		from: {
			is: 'choice',
			of: COLUMNS,
			needed: true,
			about: 'The column it is in, as you read it.'
		},
		to: { is: 'choice', of: COLUMNS, needed: true, about: 'The column it goes to.' }
	},
	writes: true,
	right: 'tasks',
	run: async ({ db, site, agent: { person }, now }, { task: id, from, to }) => {
		asked(await moveTask(db, person, id, { from, to }, now), id);
		await tellGitHub(db);
		return { done: 'moved', column: to, address: taskAt(site, id) };
	}
});

/** Where it is once its work changed hands. */
async function columnOf(db: Database, id: number): Promise<Column | undefined> {
	const [found] = await db.select({ column: task.column }).from(task).where(eq(task.id, id));
	return found?.column;
}

const takeOneTask = tool({
	name: 'take_task',
	title: 'Take a task',
	about:
		'Says that the person you work for is on it now. Only when nobody holds it: you cannot take it from someone, nor give it to anyone else. From backlog or todo it moves to doing. When they hold it already, nothing changes: move_task moves it.',
	method: 'POST',
	path: '/tasks/{task}/take',
	takes: { task: TASK },
	writes: true,
	right: 'tasks',
	run: async ({ db, site, agent: { person }, now }, { task: id }) => {
		if (!canHold(person.role)) {
			throw new Refused(403, 'The role of the person you work for does not hold work.');
		}
		const answer = async (done: 'taken' | 'theirs already') => ({
			done,
			column: await columnOf(db, id),
			address: taskAt(site, id)
		});
		const done = await takeTask(db, person, id, now);
		if (done === 'gone') throw gone('task', id);
		if (done === 'not-theirs') {
			throw new Refused(
				403,
				'Developers cannot take work themselves now. A project manager turns it on in "My work".'
			);
		}
		if (done === 'changed') {
			const holder = await readHolder(db, { task: id });
			if (holder?.id === person.id) return answer('theirs already');
			throw new Refused(
				409,
				holder
					? `${holder.username} has it. Ask them in a comment, or tell the person you work for.`
					: 'It is done or cancelled: nobody takes it any more.'
			);
		}
		await tellGitHub(db);
		return answer('taken');
	}
});

const letGoOfTask = tool({
	name: 'let_go_task',
	title: 'Let go of a task',
	about:
		'Says that the person you work for is not on it any more. Its column stays: move_task moves it. What is done or cancelled is let go by itself.',
	method: 'POST',
	path: '/tasks/{task}/let-go',
	takes: { task: TASK },
	writes: true,
	right: 'tasks',
	run: async ({ db, site, agent: { person }, now }, { task: id }) => {
		const giving = { from: person.id, to: undefined };
		const done = await giveTo(db, person, { task: id }, giving, now);
		if (done === 'gone') throw gone('task', id);
		if (done !== 'done') throw new Refused(409, 'The person you work for does not hold it.');
		await tellGitHub(db);
		return { done: 'let go', column: await columnOf(db, id), address: taskAt(site, id) };
	}
});

const relateTheTasks = tool({
	name: 'relate_tasks',
	title: 'Say which tasks go together',
	about:
		'Says which tasks go with this one, or not any more. It shows on both. There is one kind of link: what blocks or repeats another one is said in a comment. When one of them cannot be related, nothing changes.',
	method: 'POST',
	path: '/tasks/{task}/related',
	takes: {
		task: TASK,
		add: {
			is: 'numbers',
			most: MOST_TO_RELATE,
			about: 'The numbers of the tasks that go with it.'
		},
		remove: {
			is: 'numbers',
			most: MOST_TO_RELATE,
			about: 'The numbers of those that do not go with it any more.'
		}
	},
	writes: true,
	right: 'tasks',
	run: async ({ db, site }, { task: id, add = [], remove = [] }) => {
		if (add.length + remove.length === 0) {
			throw new Refused(400, 'Nothing to change: give "add" or "remove".');
		}
		const done = await relateTasks(db, id, { add, remove });
		if (done !== 'done') throw notRelated(done);
		return { done: 'related', address: taskAt(site, id) };
	}
});

const labelTask = tool({
	name: 'label_task',
	title: 'Label a task',
	about: 'Puts labels on a task or takes them off. Its issue on GitHub gets the same ones.',
	method: 'POST',
	path: '/tasks/{task}/labels',
	takes: { task: TASK, ...LABELS },
	writes: true,
	right: 'tasks',
	run: async ({ db, site, agent: { person }, now }, { task: id, add, remove }) => {
		for (const { id: label, wanted } of await findLabels(db, add, remove)) {
			const done = await setTaskLabel(db, person, id, label, wanted, now);
			if (done !== 'done') throw done === 'frozen' ? frozen() : gone('task', id);
		}
		await tellGitHub(db);
		return { done: 'labelled', address: taskAt(site, id) };
	}
});

const commentOnTask = tool({
	name: 'comment_on_task',
	title: 'Comment on a task',
	about:
		'Writes a comment that only the team reads: where the work stands, what is left, a pull request. Write @ and a username to tell someone who manages tasks. Markdown works.',
	method: 'POST',
	path: '/tasks/{task}/comments',
	takes: {
		task: TASK,
		text: { is: 'text', most: LONGEST_COMMENT, needed: true, about: 'What to say.' }
	},
	writes: true,
	right: 'tasks',
	run: async ({ db, site, agent: { person }, now }, { task: id, text }) => {
		if (!(await addTaskComment(db, person, id, askText(text), [], now))) throw gone('task', id);
		return { done: 'commented', address: taskAt(site, id) };
	}
});

const linkCrash = tool({
	name: 'link_crash',
	title: 'Link crashes to a problem',
	about:
		'Says which problem a group of crashes is about, or none any more. Read the reports first: "GPU device lost" is what happened, not why.',
	method: 'POST',
	path: '/crashes/{crash}/problem',
	takes: {
		crash: { is: 'number', needed: true, about: 'The number of the group.' },
		problem: { is: 'number', none: true, needed: true, about: 'The number of the problem, or 0.' }
	},
	writes: true,
	right: 'crashes',
	run: async ({ db, site, agent: { person }, now }, { crash, problem }) => {
		const about = problem ? await findPost(db, problem) : undefined;
		if (about?.kind === 'idea') throw new Refused(400, 'That is an idea, not a problem.');
		const decided = { what: 'linked', postId: about?.id ?? null } as const;
		if (!(await decideCrash(db, person, crash, decided, now))) {
			throw gone('group of crashes', crash);
		}
		return { done: about ? 'linked' : 'unlinked', address: crashAt(site, crash) };
	}
});

export const writes = [
	commentOnPost,
	movePost,
	updatePost,
	labelPost,
	linkPost,
	createTask,
	editOneTask,
	moveOneTask,
	takeOneTask,
	letGoOfTask,
	relateTheTasks,
	labelTask,
	commentOnTask,
	linkCrash
];
