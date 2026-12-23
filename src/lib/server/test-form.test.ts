import { beforeAll, expect, it } from 'vitest';
import { rightsOf } from '../roles.ts';
import { MOST_STEPS } from '../tests.ts';
import type { Database } from './db/index.ts';
import { person, post, task } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { changeSteps, readDraft, readTestForm } from './test-form.ts';

let db: Database;
let nova: string;
const manager = { id: '', role: 'manager' as const, rights: rightsOf('manager') };

beforeAll(async () => {
	db = await openForTests();
	const [one] = await db
		.insert(person)
		.values({ username: 'nova.form', avatarKey: 'b9000000-0000-4000-8000-000000000001' })
		.returning({ id: person.id });
	nova = one?.id ?? '';
}, 60_000);

function form(fields: Record<string, string | string[]>): FormData {
	const data = new FormData();
	for (const [name, value] of Object.entries(fields)) {
		for (const one of [value].flat()) data.append(name, one);
	}
	return data;
}
const GOOD = { title: 'Try the doors', step: 'Open one.', expect: '', group: 'tester' };
const wrong = async (fields: Record<string, string | string[]>, who = manager) => {
	const read = await readTestForm(db, who, form({ ...GOOD, ...fields }));
	return 'wrong' in read ? read.wrong : [];
};

it('reads a whole test, with who is asked by name', async () => {
	const [[about], [work]] = await Promise.all([
		db
			.insert(post)
			.values({ kind: 'idea', title: 'Doors', body: 'x', authorId: nova })
			.returning({ id: post.id }),
		db.insert(task).values({ title: 'Doors' }).returning({ id: task.id })
	]);
	const read = await readTestForm(
		db,
		manager,
		form({
			title: '  Try   the doors ',
			step: ['Open one.', '', 'Close it.'],
			expect: ['It opens.', '', ''],
			build: ' 0.9.18 ',
			link: 'https://hub.example/build',
			due: '2030-01-31',
			task: `https://hub.example/tasks/${String(work?.id)}`,
			post: `#${String(about?.id)}`,
			group: ['qa', 'moderator'],
			person: [nova, 'nobody', 'b9000000-0000-4000-8000-0000000000ff'],
			others: 'Nova Form, nova.form'
		})
	);
	expect(read).toEqual({
		text: {
			title: 'Try the doors',
			steps: [
				{ text: 'Open one.', expect: 'It opens.' },
				{ text: 'Close it.', expect: '' }
			],
			build: '0.9.18',
			link: 'https://hub.example/build',
			due: '2030-01-31',
			taskId: work?.id,
			postId: about?.id,
			groups: ['qa'],
			people: [nova]
		}
	});
});

it('says everything that is wrong at once', async () => {
	expect(await wrong({ title: ' ', step: ' ', group: [] })).toEqual(['title', 'steps', 'who']);
	expect(await wrong({ step: ['Open one.', ''], expect: ['', 'It opens.'] })).toEqual(['step']);
	for (const link of ['http://hub.example', 'javascript:alert(1)', 'hub', 'https://']) {
		expect(await wrong({ link }), link).toEqual(['link']);
	}
	for (const due of ['tomorrow', '2030-13-01', '1999-01-01']) {
		expect(await wrong({ due }), due).toEqual(['due']);
	}
	expect(await wrong({ task: '999999', post: 'doors' })).toEqual(['task', 'post']);
	expect(await wrong({})).toEqual([]);
});

it('says which names nobody has', async () => {
	const read = await readTestForm(db, manager, form({ ...GOOD, others: 'nova.form; no.body, !' }));
	expect(read).toMatchObject({ wrong: ['others'], unknown: ['no.body', '!'] });
});

it('leaves the task alone when they do not manage tasks', async () => {
	const who = { ...manager, rights: ['test-bench' as const, 'create-tests' as const] };
	const read = await readTestForm(db, who, form({ ...GOOD, task: '999999' }));
	expect('text' in read && 'taskId' in read.text).toBe(false);
	expect('text' in read).toBe(true);
});

it('adds a step or takes one away without JavaScript', () => {
	const two = { ...GOOD, step: ['One', 'Two'], expect: ['1', '2'] };
	const steps = (fields: Record<string, string | string[]>) =>
		changeSteps(form(fields)).steps.map(({ text }) => text);
	expect(steps(two)).toEqual(['One', 'Two', '']);
	expect(steps({ ...two, less: '0' })).toEqual(['Two']);
	expect(steps({ ...GOOD, less: '0' })).toEqual(['']);
	const many = Array.from({ length: MOST_STEPS + 3 }, () => 'One');
	expect(steps({ step: many, expect: many })).toHaveLength(MOST_STEPS);
	expect(readDraft(form({ step: many })).steps).toHaveLength(MOST_STEPS);
});
