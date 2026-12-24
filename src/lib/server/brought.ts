import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Database } from './db/index.ts';
import { comment, follow, post, vote } from './db/schema.ts';

// What someone wrote on GitHub before the hub goes back to them (docs/SPEC.md, 8.2).

/** These posts, and those they were merged into, each with the one below it on the way. */
const wayFrom = (ids: number[]) => sql`
	with recursive way(id, merged_into) as (
		select id, merged_into from ${post} where ${inArray(post.id, ids)}
		union all
		select next.id, next.merged_into from ${post} as next join way on way.merged_into = next.id
	)`;

/**
 * They showed that this GitHub account is theirs: the posts and the comments it wrote are theirs too,
 * wherever they are now. Some came by way of Fider, where the team had moved them. The hub needs the
 * number of the account on them no longer.
 */
export async function giveBackWritten(
	step: Database,
	me: string,
	githubId: number,
	now: Date
): Promise<void> {
	const theirs = { authorId: me, sourceAccount: null };
	const isIts = (table: typeof post | typeof comment) =>
		and(eq(table.sourceAccount, githubId), isNull(table.authorId));
	await step.update(comment).set(theirs).where(isIts(comment));
	const posts = await step.update(post).set(theirs).where(isIts(post)).returning({ id: post.id });
	if (posts.length === 0) return;

	const about = posts.map(({ id }) => ({ postId: id, personId: me, createdAt: now }));
	// The bell reads from here since when they are told: what happened before is no news for them.
	await step
		.insert(follow)
		.values(about.map((one) => ({ ...one, wanted: true })))
		.onConflictDoNothing();
	const added = await step
		.insert(vote)
		.values(about)
		.onConflictDoNothing()
		.returning({ id: vote.postId });
	const voted = added.map(({ id }) => id);
	if (voted.length > 0) await countOnce(step, me, voted, now);
}

/**
 * Whoever wrote a post was counted on its board. Their vote here takes the place of that one, and it
 * goes along to the posts that this one was merged into, as with a merge.
 */
async function countOnce(step: Database, me: string, ids: number[], now: Date): Promise<void> {
	// A post holds the old votes of those that were merged into it: only its own have theirs.
	const own = sql`${post.oldVotes} - (
		select coalesce(sum(merged.old_votes), 0) from ${post} as merged
		where merged.merged_into = ${post.id}
	)`;
	const counted = await step
		.select({ id: post.id })
		.from(post)
		.where(and(inArray(post.id, ids), sql`${own} > 0`));
	if (counted.length > 0) {
		await step.execute(sql`${wayFrom(counted.map(({ id }) => id))}
			update ${post} set old_votes = old_votes - less.votes
			from (select id, count(*)::int as votes from way group by id) as less
			where ${post.id} = less.id`);
	}
	await step.execute(sql`${wayFrom(ids)}
		insert into ${vote} (post_id, person_id, came_from, created_at)
		select merged_into, ${me}::uuid, min(id), ${now.toISOString()}::timestamptz
		from way where merged_into is not null
		group by merged_into
		on conflict do nothing`);
}
