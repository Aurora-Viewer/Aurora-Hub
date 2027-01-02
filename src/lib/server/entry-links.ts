import { inArray } from 'drizzle-orm';
import { changeWords } from '../writing/change.ts';
import type { Block } from '../writing/written.ts';
import type { Database } from './db/index.ts';
import { archivedTask } from './db/schema.ts';

// "AV-5690" in a task or in one of its comments leads to that entry of the archive (docs/SPEC.md, 7.4).

/** Not in the name of a file, of a branch or of a page. */
const ENTRY = /(?<![\w/-])AV-([1-9]\d{0,8})(?![\w-])/g;

/** More than anyone writes in a task and its comments. What comes after stays plain text. */
const MOST_NUMBERS = 2000;

/** The same texts, with a link where they say the number of an entry, done or not. One question for all. */
export async function linkEntries(db: Database, texts: Block[][]): Promise<Block[][]> {
	const said = new Set<number>();
	for (const written of texts) {
		changeWords(
			written,
			ENTRY,
			([, number]) => {
				if (said.size < MOST_NUMBERS) said.add(Number(number));
				return undefined;
			},
			true
		);
	}
	if (said.size === 0) return texts;
	const found = await db
		.select({ number: archivedTask.number })
		.from(archivedTask)
		.where(inArray(archivedTask.number, [...said]));
	// A number that never came to the archive stays plain text.
	const known = new Set(found.map(({ number }) => number));
	return texts.map((written) =>
		changeWords(
			written,
			ENTRY,
			([text, digits]) => {
				const number = Number(digits);
				return known.has(number) ? { kind: 'entry', number, text } : undefined;
			},
			true
		)
	);
}
