import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { TestNews } from '../bell.ts';
import { seesAllTests, type Bencher } from '../tests.ts';
import type { Database } from './db/index.ts';
import { person, test, testAnswer, testAsk, testRead } from './db/schema.ts';
import { isGood } from './tests.ts';

// What the bell says of tests (docs/SPEC.md, section 10). Like the rest of it, it is read from what is
// there: a test that is closed asks nobody any more, and an answer that changed takes its news back.

/** Enough to fill the bell. */
const MOST_NEWS = 100;

/**
 * A test asks for them, or asks again because its steps changed. And for whoever wrote it: someone
 * failed, or everyone passed. What their group was asked before they first came is on the page of the
 * tests, and is no news.
 */
const newsFor = ({ id: me, role }: Bencher) => sql`(
	select asked.test_id, asked.created_at as at, 'asked' as what, null::uuid as person_id
	from ${testAsk} as asked join ${test} as about on about.id = asked.test_id
	where (asked.person_id = ${me} or (asked.role = ${role}
			and asked.created_at >= (select created_at from ${person} where id = ${me})))
		and about.closed_at is null and about.author_id is distinct from ${me}
	union all
	select about.id, about.steps_at, 'again', null
	from ${testAnswer} as said join ${test} as about on about.id = said.test_id
	where said.person_id = ${me} and said.answered_at < about.steps_at
		and about.closed_at is null and about.author_id is distinct from ${me}
		and (${role} = 'qa' or exists (
			select 1 from ${testAsk} as asked
			where asked.test_id = about.id and (asked.person_id = ${me} or asked.role = ${role})
		))
	union all
	select about.id, said.answered_at, said.verdict, said.person_id
	from ${testAnswer} as said join ${test} as about on about.id = said.test_id
	where about.author_id = ${me} and said.person_id is distinct from ${me}
		and said.answered_at >= about.steps_at and said.verdict in ('failed', 'passed')
) as news`;

/** One line for each test with news, the newest first. "between" is for local chat: what came then. */
export async function readTestNews(
	db: Database,
	who: Bencher,
	between?: { after: Date; until: Date }
): Promise<TestNews[]> {
	const unread = sql<boolean>`news.at > greatest(${testRead.at}, (select all_read_at from ${person} where id = ${who.id}), '-infinity')`;
	const found = await db
		.selectDistinctOn([test.id], {
			id: test.id,
			title: test.title,
			at: sql`news.at`.mapWith(testRead.at),
			what: sql<TestNews['what']>`news.what`,
			by: person.username,
			unread
		})
		.from(newsFor(who))
		.innerJoin(test, eq(test.id, sql`news.test_id`))
		.leftJoin(person, eq(person.id, sql`news.person_id`))
		.leftJoin(testRead, and(eq(testRead.testId, test.id), eq(testRead.personId, who.id)))
		.where(
			and(
				sql`${test.removedAt} is null`,
				// One who passed is no news: that all of them did is.
				sql`(news.what <> 'passed' or ${isGood})`,
				// Whoever wrote it may not see the tests any more.
				seesAllTests(who) ? undefined : sql`news.what in ('asked', 'again')`,
				between &&
					sql`${unread} and news.at > ${between.after.toISOString()} and news.at <= ${between.until.toISOString()}`
			)
		)
		.orderBy(test.id, sql`news.at desc`);
	return found
		.map((one) => ({ ...one, kind: 'test' as const }))
		.sort((a, b) => b.at.getTime() - a.at.getTime())
		.slice(0, MOST_NEWS);
}

/** Who may have such news, for local chat. */
export const toldByTests = (lately: (when: SQL) => SQL): SQL => sql`
	select asked.created_at, someone.id
	from ${testAsk} as asked
	join ${person} as someone on someone.id = asked.person_id or someone.role::text = asked.role
	where ${lately(sql`asked.created_at`)}
	union all
	select about.steps_at, said.person_id
	from ${testAnswer} as said join ${test} as about on about.id = said.test_id
	where ${lately(sql`about.steps_at`)}
	union all
	select said.answered_at, about.author_id
	from ${testAnswer} as said join ${test} as about on about.id = said.test_id
	where ${lately(sql`said.answered_at`)}`;

/** They read that test, as it was then. */
export async function markTestRead(
	db: Database,
	personId: string,
	testId: number,
	at: Date
): Promise<void> {
	if ((await db.$count(test, eq(test.id, testId))) === 0) return;
	await db
		.insert(testRead)
		.values({ testId, personId, at })
		.onConflictDoUpdate({
			target: [testRead.testId, testRead.personId],
			// A page left open since yesterday takes nothing back.
			set: { at: sql`greatest(${testRead.at}, excluded.at)` }
		});
}
