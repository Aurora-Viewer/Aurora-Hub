import { and, desc, eq, inArray, notInArray, sql, type SQL } from 'drizzle-orm';
import type { Kind, PostRow, SimilarPost } from '../board.ts';
import { plainText } from '../writing/written.ts';
import { hasWord, isShown, readRows, votesOf } from './board.ts';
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

/** How many of these posts have each word, for the words that one of them has. */
async function countWords(db: Database, words: string[], among: SQL | undefined) {
	const list = sql.join(
		words.map((word) => sql`${word}`),
		sql`, `
	);
	const counted = await db
		.select({ word: sql<string>`word`, known: sql<number>`count(*)`.mapWith(Number) })
		.from(post)
		.innerJoin(sql`unnest(array[${list}]::text[]) as asked(word)`, hasWord(sql`word`))
		.where(among)
		.groupBy(sql`word`);
	return new Map(counted.map((row) => [row.word, row.known]));
}

const rarityOf = (known: number, total: number) => Math.log(1 + total / (1 + known));

/** The posts that share words with this one, those that share the most first. */
async function findSharing(
	db: Database,
	{ title, text = '', not = [] }: Omit<Asked, 'kind'>,
	most: number
) {
	const inTitle = wordsOf(title);
	const inText = wordsOf(plainText(text));
	const typed = new Map([...inText, ...inTitle].slice(0, 2 * MOST_WORDS));
	if (typed.size === 0) return undefined;

	const known = await countWords(db, [...typed.keys()], isShown);
	const total = await db.$count(post, isShown);
	const rarity = (word: string) => rarityOf(known.get(word) ?? 0, total);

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
		.innerJoin(sql`(values ${weights}) as asked(word, weight)`, hasWord(sql`word`))
		.where(and(isShown, not.length > 0 ? notInArray(post.id, not) : undefined))
		.groupBy(post.id)
		.orderBy(desc(score), desc(post.id))
		.limit(most);
	return { found, typed, inTitle, rarity };
}

/** The numbers of those that share the most words, close or not. */
export async function findNear(
	db: Database,
	asked: Omit<Asked, 'kind'>,
	most: number
): Promise<number[]> {
	return (await findSharing(db, asked, most))?.found.map(({ id }) => id) ?? [];
}

/** The posts that may say the same thing, the closest first. */
export async function findSimilar(
	db: Database,
	{ kind, ...asked }: Asked,
	viewer?: string
): Promise<SimilarPost[]> {
	const sharing = await findSharing(db, asked, 30);
	if (!sharing) return [];
	const { found, typed, inTitle, rarity } = sharing;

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

/**
 * The posts of one list that share the most with a search no post answers whole, the most wanted
 * first when they share as much. A word nobody wrote says nothing here: it may be typed wrong.
 */
export async function findClosest(
	db: Database,
	kind: Kind,
	text: string,
	viewer?: string
): Promise<PostRow[]> {
	const typed = [...wordsOf(text).keys()];
	if (typed.length === 0) return [];
	const inList = and(isShown, eq(post.kind, kind));
	const known = await countWords(db, typed, inList);
	if (known.size === 0) return [];
	const total = await db.$count(post, inList);

	const weights = sql.join(
		[...known].map(([word, count]) => sql`(${word}::text, ${rarityOf(count, total)}::float8)`),
		sql`, `
	);
	const titled = sql`word = any(${post.titleWords})`;
	const found = await db
		.select({ id: post.id })
		.from(post)
		.innerJoin(sql`(values ${weights}) as asked(word, weight)`, hasWord(sql`word`))
		.where(inList)
		.groupBy(post.id)
		.orderBy(
			desc(sql`sum(weight * case when ${titled} then 1 else ${IN_TEXT}::float8 end)`),
			desc(votesOf()),
			desc(post.id)
		)
		.limit(MOST_SHOWN);

	const ids = found.map((row) => row.id);
	const rows = await readRows(db, viewer, inArray(post.id, ids));
	return rows.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
