import { and, desc, inArray, notInArray, sql, type SQL } from 'drizzle-orm';
import type { Kind, SimilarPost } from '../board.ts';
import { plainText } from '../writing/written.ts';
import { isShown, readRows } from './board.ts';
import type { Database } from './db/index.ts';
import { post } from './db/schema.ts';
import { MOST_WORDS, wordsOf } from './words.ts';

// Finds the posts that say the same thing, by their words. Two people never write the same
// sentence, so a word counts more when few posts have it, and more in a title than in a text.

export interface Asked {
	kind: Kind;
	title: string;
	/** Everything else they wrote, once there is something. */
	text?: string;
	/** Posts they said are not the same. */
	not?: number[];
}

const MOST_SHOWN = 4;
/** A word of a text says less than one of a title. */
const IN_TEXT = 0.5;

/** The posts that may say the same thing, the closest first. */
export async function findSimilar(
	db: Database,
	{ kind, title, text = '', not = [] }: Asked,
	viewer?: string
): Promise<SimilarPost[]> {
	const inTitle = wordsOf(title);
	const inText = wordsOf(plainText(text));
	const typed = new Map([...inText, ...inTitle].slice(0, 2 * MOST_WORDS));
	if (typed.size === 0) return [];

	const has = (word: SQL) => {
		const one = sql`array[${word}]::text[]`;
		return sql`(${post.titleWords} @> ${one} or ${post.bodyWords} @> ${one})`;
	};
	const list = sql.join(
		[...typed.keys()].map((word) => sql`${word}`),
		sql`, `
	);
	const asked = sql`unnest(array[${list}]::text[]) as asked(word)`;
	const counted = await db
		.select({ word: sql<string>`word`, known: sql<number>`count(*)`.mapWith(Number) })
		.from(post)
		.innerJoin(asked, has(sql`word`))
		.where(isShown)
		.groupBy(sql`word`);
	const known = new Map(counted.map((row) => [row.word, row.known]));
	const total = await db.$count(post, isShown);
	const rarity = (word: string) => Math.log(1 + total / (1 + (known.get(word) ?? 0)));

	const weights = sql.join(
		[...typed.keys()].map(
			(word) => sql`(${word}::text, ${rarity(word) * (inTitle.has(word) ? 1 : IN_TEXT)}::float8)`
		),
		sql`, `
	);
	const titled = sql`word = any(${post.titleWords})`;
	const score = sql<number>`sum(weight * case when ${titled} then 1 else ${IN_TEXT}::float8 end)`;
	const found = await db
		.select({
			id: post.id,
			kind: post.kind,
			titleWords: post.titleWords,
			shared: sql<string>`string_agg(word, ' ' order by weight desc)`
		})
		.from(post)
		.innerJoin(sql`(values ${weights}) as asked(word, weight)`, has(sql`word`))
		.where(and(isShown, not.length > 0 ? notInArray(post.id, not) : undefined))
		.groupBy(post.id)
		.orderBy(desc(score), desc(post.id))
		.limit(30);

	const worth = (words: string[]) => words.reduce((sum, word) => sum + rarity(word), 0);
	const mine = worth([...inTitle.keys()]);
	const close = found
		.map((row) => {
			const words = row.shared.split(' ');
			const theirs = new Set(row.titleWords);
			const both = words.filter((word) => theirs.has(word));
			const others = words.filter((word) => !theirs.has(word) && inTitle.has(word));
			// How much of my title they say, and how much of their title I say.
			const said =
				mine === 0
					? 0
					: (worth(both.filter((word) => inTitle.has(word))) + IN_TEXT * worth(others)) / mine;
			const covered = both.length / Math.max(1, theirs.size);
			const very =
				(both.length >= 2 && said >= 0.6 && covered >= 0.25) ||
				(both.length >= 3 && covered >= 0.7);
			return {
				id: row.id,
				words,
				very,
				near: Math.max(said, both.length >= 2 ? covered : 0) * (row.kind === kind ? 1 : 0.85)
			};
		})
		.filter((one) => one.very || one.near >= 0.4)
		.sort((a, b) => Number(b.very) - Number(a.very) || b.near - a.near)
		.slice(0, MOST_SHOWN);
	if (close.length === 0) return [];

	const ids = close.map((one) => one.id);
	const rows = new Map(
		(await readRows(db, viewer, inArray(post.id, ids))).map((row) => [row.id, row])
	);
	return close.flatMap((one) => {
		const row = rows.get(one.id);
		const shared = one.words.map((word) => typed.get(word)?.toLowerCase() ?? word).slice(0, 4);
		return row ? [{ ...row, very: one.very, shared }] : [];
	});
}
