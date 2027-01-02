import { describe, expect, it } from 'vitest';
import { readArchivedEntry } from '../../importing.ts';
import { openPlan, toEntry, type PlanIssue, type PlanMore, type PlanSetup } from './plan.ts';

const SETUP: PlanSetup = {
	columns: [
		{ id: 1, name: 'Backlog', stateType: 'backlog' },
		{ id: 2, name: 'Todo', stateType: 'unstarted' },
		{ id: 3, name: 'In Progress', stateType: 'started' },
		{ id: 4, name: 'Grid check', stateType: 'started' },
		{ id: 5, name: 'Done', stateType: 'completed' },
		{ id: 6, name: 'Canceled', stateType: 'canceled' }
	],
	labels: [
		{ id: 11, name: 'render' },
		{ id: 12, name: 'Old section' }
	],
	people: []
};
const NOTHING: PlanMore = { comments: [], links: [] };
const anIssue = (more: Partial<PlanIssue> = {}): PlanIssue => ({
	id: 9001,
	sequenceNumber: 41,
	title: 'Wind the clock',
	description: 'Every **evening**.',
	columnId: 1,
	labelIds: [],
	priority: null,
	initiative: null,
	archivedAt: null,
	createdAt: '2026-12-18T07:52:28.916Z',
	...more
});
const comment = (body: string, day = '20', actorName = 'clockwork.owl') => ({
	kind: 'comment',
	body,
	actorName,
	createdAt: `2026-12-${day}T10:00:00.000Z`
});

describe('a task of the old list', () => {
	it.each([
		[1, 'backlog'],
		[2, 'todo'],
		[3, 'doing'],
		[4, 'check'],
		[5, undefined],
		[6, undefined],
		[7, undefined]
	])('goes from the column %i to %s', (columnId, column) => {
		expect(toEntry(anIssue({ columnId }), SETUP, NOTHING, [])?.column).toBe(column);
	});

	it('stays there once it was archived', () => {
		const archivedAt = '2026-12-20T10:00:00.000Z';
		expect(toEntry(anIssue({ archivedAt }), SETUP, NOTHING, [])).toBeUndefined();
	});

	it('keeps all that the archive shows, and is taken as it is', () => {
		const one = anIssue({
			columnId: 4,
			labelIds: [12, 11, 12, 99],
			priority: 'urgent',
			initiative: { title: '1.0 Clocks' }
		});
		const more = { comments: [comment('It ticks.')], links: [7, 41, 7, 9] };
		const entry = toEntry(one, SETUP, more, []);
		expect(entry).toEqual({
			number: 41,
			title: 'Wind the clock',
			body: 'Every **evening**.',
			column: 'check',
			priority: 'urgent',
			labels: ['Old section', 'render'],
			epic: '1.0 Clocks',
			// Each one once, and never itself.
			links: [7, 9],
			comments: [{ at: '2026-12-20T10:00:00.000Z', body: 'It ticks.' }],
			at: '2026-12-18T07:52:28.916Z'
		});
		expect(readArchivedEntry(entry, new Date('2027-01-02'))).toEqual({ read: entry });
	});

	it('has no text, no priority and no epic when it had none', () => {
		const entry = toEntry(anIssue({ description: null, priority: 'none' }), SETUP, NOTHING, []);
		expect(entry).toMatchObject({ body: '', priority: null, epic: null, labels: [] });
	});

	it('brings nobody’s name', () => {
		const more = {
			comments: [
				comment('Thanks @clockwork.owl, it ticks.'),
				comment('Ask @brass.fox first.', '21')
			],
			links: []
		};
		const one = anIssue({ description: 'Seen by @brass.fox on the PC of clockwork.owl.' });
		const entry = toEntry(one, SETUP, more, ['clockwork.owl', 'brass.fox']);
		expect(entry?.comments).toHaveLength(2);
		for (const name of ['clockwork', 'brass.fox']) {
			expect(JSON.stringify(entry)).not.toContain(name);
		}
	});

	it('loses e-mail addresses, and the names one says to take out everywhere', () => {
		const description =
			'Ask Clockwork, or write to ada.stone@example.com. See github.com/Clockwork/x.';
		const one = anIssue({ title: 'CLOCKWORK’s clock', description });
		const entry = toEntry(one, SETUP, NOTHING, ['clockwork'], ['Clockwork']);
		expect(entry?.title).toBe('someone’s clock');
		expect(entry?.body).toBe('Ask someone, or write to …. See github.com/Clockwork/x.');
	});

	it('has its comments in order, without the empty ones', () => {
		const more = {
			comments: [comment('Second.', '22'), comment('  '), comment('First.', '21')],
			links: []
		};
		const entry = toEntry(anIssue(), SETUP, more, []);
		expect(entry?.comments.map((one) => one.body)).toEqual(['First.', 'Second.']);
	});

	it('is read at once, however long a word in it is', () => {
		const description = `${'b'.repeat(150_000)} or ada.stone@example.com`;
		const from = performance.now();
		const entry = toEntry(anIssue({ description }), SETUP, NOTHING, ['clockwork'], ['Clockwork']);
		expect(performance.now() - from).toBeLessThan(1000);
		expect(entry?.body).not.toContain('ada');
	});

	it('is cut where the hub stops, and says so', () => {
		const entry = toEntry(
			anIssue({ title: 'a'.repeat(300), description: 'b'.repeat(70_000) }),
			SETUP,
			NOTHING,
			[]
		);
		expect(readArchivedEntry(entry, new Date('2027-01-02'))).toHaveProperty('read');
		expect(entry?.title).toMatch(/…$/);
		expect(entry?.body).toMatch(/The rest stayed in It’s a Plan\.$/);
	});
});

describe('It’s a Plan', () => {
	const KEY = 'made-up-key-of-a-test';
	const waits: number[] = [];
	const open = (ask: (address: string, turn: number) => Response | Promise<Response>) => {
		const asked: { address: string; request: RequestInit }[] = [];
		const plan = openPlan({
			api: 'https://plan.example/api/',
			project: 'clocks.AV',
			key: KEY,
			ask: async (address, request) => {
				asked.push({ address, request });
				return ask(address, asked.length);
			},
			wait: (time) => {
				waits.push(time);
				return Promise.resolve();
			}
		});
		return { plan, asked };
	};
	const why = async (going: Promise<unknown>) => {
		try {
			await going;
		} catch (reason) {
			return String(reason);
		}
		return 'fine';
	};

	it('is asked for the project and for all of its tasks', async () => {
		const { plan, asked } = open((address) =>
			Response.json(
				address.endsWith('/board')
					? { issues: [anIssue()] }
					: {
							...SETUP,
							people: undefined,
							assignees: [{ name: 'Brass Fox', username: 'brass.fox' }, {}]
						}
			)
		);
		expect(await plan.setup()).toEqual({ ...SETUP, people: ['Brass Fox', 'brass.fox'] });
		expect(await plan.board()).toEqual([anIssue()]);
		expect(asked.map(({ address }) => address)).toEqual([
			'https://plan.example/api/projects/clocks.AV',
			'https://plan.example/api/projects/clocks.AV/issues/board'
		]);
	});

	it('gives the comments of a task, with their answers, and its links', async () => {
		const { plan, asked } = open((address) => {
			if (!address.includes('/feed')) {
				return Response.json({
					links: [{ issue: { sequenceNumber: 7 } }, { issue: { sequenceNumber: 9 } }]
				});
			}
			return address.includes('cursor=two')
				? Response.json({ items: [comment('Third.', '23')], nextCursor: null })
				: Response.json({
						items: [{ ...comment('First.', '21'), replies: [comment('Second.', '22')] }],
						nextCursor: 'two'
					});
		});
		const more = await plan.more(9001);
		expect(more.links).toEqual([7, 9]);
		expect(more.comments.map((one) => one.body)).toEqual(['First.', 'Second.', 'Third.']);
		// A task has its own address there, outside of its project.
		expect(asked.map(({ address }) => address)).toEqual([
			'https://plan.example/api/issues/9001',
			'https://plan.example/api/issues/9001/feed?filter=comments&order=asc&limit=100',
			'https://plan.example/api/issues/9001/feed?filter=comments&order=asc&limit=100&cursor=two'
		]);
	});

	it('gets the key in its header and nowhere else, whatever happens', async () => {
		const { plan, asked } = open(() => new Response('no', { status: 403 }));
		const said = await why(plan.more(9001));
		expect(said).toContain('403');
		expect(said).toContain('/issues/9001');
		expect(said).not.toContain(KEY);
		for (const { address, request } of asked) {
			expect(address).not.toContain(KEY);
			expect(request.headers).toMatchObject({ 'x-api-key': KEY });
			// Another site would get the key with it.
			expect(request.redirect).toBe('manual');
		}
	});

	it('is asked over https only', () => {
		const given = { project: 'clocks.AV', key: KEY };
		expect(() => openPlan({ ...given, api: 'http://plan.example' })).toThrow('https');
		expect(() => openPlan({ ...given, api: 'plan' })).toThrow('https');
	});

	it('is asked again when it is busy, and waits as long as it says', async () => {
		waits.length = 0;
		const { plan, asked } = open((_, turn) => {
			if (turn === 1) return new Response('', { status: 429, headers: { 'retry-after': '7' } });
			if (turn === 2) return new Response('', { status: 502 });
			if (turn === 3) throw new TypeError('fetch failed');
			return Response.json({ issues: [] });
		});
		expect(await plan.board()).toEqual([]);
		expect(asked).toHaveLength(4);
		expect(waits[0]).toBe(7000);
		expect(waits).toHaveLength(3);
	});

	it('is not asked again when the address is wrong, nor for ever', async () => {
		const wrong = open(() => new Response('', { status: 404 }));
		expect(await why(wrong.plan.board())).toContain('/issues/board');
		expect(wrong.asked).toHaveLength(1);
		const away = open(() => new Response('', { status: 503 }));
		expect(await why(away.plan.board())).toContain('503');
		expect(away.asked.length).toBeLessThan(10);
	});

	it('is not followed to another address, and says so', async () => {
		const headers = { location: 'https://elsewhere.example/api' };
		const { plan, asked } = open(() => new Response(null, { status: 301, headers }));
		expect(await why(plan.board())).toContain('answered 301');
		expect(asked).toHaveLength(1);
	});

	it('may say more than comments: the rest is left out', async () => {
		const { plan } = open((address) =>
			Response.json(
				address.includes('/feed')
					? { items: [{ kind: 'history', createdAt: '2026-12-20T10:00:00Z' }, comment('Here.')] }
					: {}
			)
		);
		expect((await plan.more(1)).comments.map((one) => one.body)).toEqual(['Here.']);
	});

	it('says so when the answer is something else', async () => {
		const { plan } = open(() => Response.json({ hello: 'you' }));
		expect(await why(plan.board())).toContain('no list of tasks');
		expect(await why(plan.setup())).toContain('no columns');
		expect(await why(plan.more(1))).toContain('no comments');
	});
});
