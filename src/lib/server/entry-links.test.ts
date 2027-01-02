import { beforeAll, describe, expect, it } from 'vitest';
import { rightsOf } from '../roles.ts';
import { readWritten, type Block, type Inline } from '../writing/written.ts';
import type { Database } from './db/index.ts';
import { archivedTask, person } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { linkEntries } from './entry-links.ts';
import { addTask, addTaskComment, readTask } from './tasks.ts';

// 5690 is in the archive, 5691 was taken out of it, and 5692 never came.

let db: Database;
const NOW = new Date('2026-09-25T14:00:00Z');

beforeAll(async () => {
	db = await openForTests();
	const entry = { title: 'Old', body: '', column: 'backlog' as const, writtenAt: NOW };
	await db.insert(archivedTask).values([
		{ ...entry, number: 5690 },
		{ ...entry, number: 5691, title: '', removedAt: NOW }
	]);
}, 60_000);

/** The words that lead to an entry. */
function entriesOf(written: Block[] = []): string[] {
	const inLine = (line: Inline[]): string[] =>
		line.flatMap((one) => {
			if (one.kind === 'entry') return [`${one.text}=${String(one.number)}`];
			return 'inside' in one ? inLine(one.inside) : [];
		});
	return written.flatMap(function inBlock(block): string[] {
		if (block.kind === 'paragraph') return inLine(block.inside);
		if (block.kind === 'quote') return block.inside.flatMap(inBlock);
		return block.kind === 'list' ? block.items.flat().flatMap(inBlock) : [];
	});
}
const found = async (text: string) => entriesOf((await linkEntries(db, [readWritten(text)]))[0]);

describe('the number of an entry', () => {
	it.each([
		['Comes from AV-5690.', ['AV-5690=5690']],
		['**AV-5691** and (AV-5690)', ['AV-5691=5691', 'AV-5690=5690']],
		['> - _AV-5690_, as said', ['AV-5690=5690']],
		['AV-5692, which never came', []],
		['`AV-5690`, https://example.com/AV-5690, NAV-5690, AV-56901 and AV-5690-b', []],
		['[AV-5690](https://example.com)', []],
		['```\nAV-5690\n```', []]
	])('is read in %s', async (text, entries) => {
		expect(await found(text)).toEqual(entries);
	});

	it('leaves the rest of the text as it was', async () => {
		const [written] = await linkEntries(db, [readWritten('So, AV-5690: and **more AV-5692**.')]);
		expect(written).toEqual([
			{
				kind: 'paragraph',
				inside: [
					{ kind: 'text', text: 'So, ' },
					{ kind: 'entry', number: 5690, text: 'AV-5690' },
					{ kind: 'text', text: ': and ' },
					{ kind: 'bold', inside: [{ kind: 'text', text: 'more AV-5692' }] },
					{ kind: 'text', text: '.' }
				]
			}
		]);
	});

	it('asks the database nothing when there is none', async () => {
		const nobody = {} as Database;
		const texts = [readWritten('Nothing here, av 12'), []];
		expect(await linkEntries(nobody, texts)).toEqual(texts);
	});

	it('takes a text full of numbers at once', async () => {
		const many = Array.from({ length: 1250 }, (_, place) => `AV-${String(5690 + place)}`).join(' ');
		const start = performance.now();
		expect(await found(many)).toEqual(['AV-5690=5690', 'AV-5691=5691']);
		expect(performance.now() - start).toBeLessThan(1000);
	});

	it('leads there from a task and from its comments', async () => {
		const [one] = await db
			.insert(person)
			.values({
				username: 'dev.test',
				role: 'developer',
				avatarKey: 'c2000000-0000-4000-8000-000000000001'
			})
			.returning({ id: person.id });
		const dev = { id: one?.id ?? '', role: 'developer' as const, rights: rightsOf('developer') };
		const id = await addTask(db, dev, 'New', { body: 'What is left of AV-5690' }, NOW);
		await addTaskComment(db, dev, id, '@dev.test, AV-5691 too', [], NOW);
		const page = await readTask(db, id, dev, NOW);
		expect(entriesOf(page?.written)).toEqual(['AV-5690=5690']);
		expect(entriesOf(page?.said[0]?.written)).toEqual(['AV-5691=5691']);
		// What they typed stays what they typed.
		expect(page?.typed).toBe('What is left of AV-5690');
	});
});
