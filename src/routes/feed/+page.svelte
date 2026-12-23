<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconNone from '@tabler/icons-svelte/icons/messages';
	import { beforeNavigate } from '$app/navigation';
	import { feedAddress } from '#lib/address.ts';
	import { MOST_ROWS, ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import type { FeedAnswer, FeedPlace } from '#lib/feed.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { tellRead } from '#lib/read.ts';
	import { leads } from '#lib/roles.ts';
	import type { PageProps } from './$types';
	import { closed, focusOn, show, type Drafts } from './acting.ts';
	import FeedCard from './FeedCard.svelte';
	import WriteBox from './WriteBox.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.feed);
	const title = $derived(i18n.t.teamPages.feed);
	const lead = $derived(data.person !== undefined && leads(data.person.role));

	// What the last button did, said until another one does something. Without JavaScript, it comes with
	// the page, and what was refused opens its box again.
	let latest = $state<FeedAnswer>();
	const sent = $derived((form ?? undefined) as FeedAnswer | undefined);
	const answer = $derived(latest ?? sent);
	const refused = $derived(sent && 'why' in sent ? sent : undefined);
	const place = $derived<FeedPlace>({ ...data.place, open: refused?.open ?? data.place.open });
	const writing = $derived(place.open?.what === 'new');
	const said = $derived(answer && 'done' in answer ? t.did[answer.done] : '');
	/** What was pressed did nothing. A box says its own by itself. */
	const wrong = $derived.by(() => {
		if (!answer || !('why' in answer) || answer.open) return undefined;
		return answer.why === 'gone' ? t.gone : i18n.t.comments.failed;
	});
	const ondone = (done: FeedAnswer) => {
		latest = done;
	};

	const drafts: Drafts = new Map();
	beforeNavigate(({ cancel, to, type }) => {
		// On the wall, words stay in their box when another one opens. Pictures do not.
		const here = to?.route.id === '/feed';
		const lost = [...drafts.values()].some((one) => !here || one.pictures > 0);
		if (!lost) return;
		// When the whole page closes, the browser asks by itself.
		if (type === 'leave' || !confirm(i18n.t.posting.leave)) cancel();
	});

	// The news of a post is read once all that is under it is on the page.
	let told = '';
	$effect(() => {
		const { now, posts } = data;
		const once = now.toISOString();
		if (told === once) return;
		const read = posts.filter(
			(post) =>
				!post.removed &&
				post.shown.filter((one) => !one.removed).length === post.comments &&
				data.bell?.rows.some((row) => row.kind === 'feed' && row.id === post.id && row.unread)
		);
		if (read.length === 0) return;
		told = once;
		for (const { id } of read) void tellRead({ feed: id, at: now });
	});
</script>

<svelte:head>
	<title>{title} · {i18n.t.siteName}</title>
</svelte:head>

<div class="heading" class:one={data.place.post}>
	<h1>
		{#if data.place.post}
			<a href={feedAddress()}><IconBack size={20} aria-hidden="true" />{title}</a>
		{:else}
			{title}
		{/if}
	</h1>
	{#if !data.place.post}<p>{t.only}</p>{/if}
</div>

<p class="read-out" role="status">{said}</p>
{#if wrong}
	<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
{/if}

<div class="wall">
	{#if !data.place.post}
		{#if writing}
			<section class="new" aria-labelledby="new-title">
				<h2 id="new-title">{t.ask}</h2>
				<WriteBox
					id="new"
					action="post"
					{place}
					labelledby="new-title"
					placeholder={t.example}
					send={t.send}
					sending={t.sending}
					{refused}
					{drafts}
					ondone={(done: FeedAnswer) => {
						ondone(done);
						return 'done' in done ? focusOn(`post-${String(done.id)}`) : undefined;
					}}
					oncancel={async () => {
						await show(closed(place));
						await focusOn('write');
					}}
				/>
			</section>
		{:else}
			<a
				id="write"
				class="write"
				href={feedAddress({ ...place, open: { what: 'new' } })}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				<Photo username={data.person?.username ?? null} photo={data.person?.photo ?? null} mine />
				{t.ask}
			</a>
		{/if}
	{/if}

	{#each data.posts as post (post.id)}
		<FeedCard {post} {place} {lead} {refused} {drafts} now={data.now} {ondone} />
	{:else}
		{#if data.place.post}
			<EmptyList icon={IconNone} title={t.gone} text={t.goneHint} />
		{:else}
			<EmptyList icon={IconNone} title={t.none} text={t.noneHint} />
		{/if}
	{/each}

	{#if data.more && data.place.rows < MOST_ROWS}
		<a
			class="button quiet more"
			href={feedAddress({ ...place, rows: data.place.rows + ROWS_PER_PAGE })}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{i18n.t.board.showMore}
		</a>
	{/if}
</div>

<style>
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 16px;
		margin-bottom: 24px;
	}

	.heading p {
		color: var(--text-2);
	}

	/* Only one post is there: the title leads back to the others. */
	.one {
		margin: -16px 0 8px;
	}

	.one h1 {
		font-size: 17px;
		line-height: 26px;
		font-weight: 600;
		letter-spacing: 0;
	}

	h1 a {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		color: var(--teal);
	}

	.wrong {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 16px;
		color: var(--danger);
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.wall {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	/* One line, that opens when it is pressed. */
	.write {
		display: flex;
		align-items: center;
		gap: 16px;
		min-height: 72px;
		padding: 12px 23px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius-card);
		background: var(--field);
		color: var(--text-2);
	}

	.write:hover {
		border-color: var(--border-hover);
		color: var(--text);
		text-decoration: none;
	}

	.new {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.more {
		align-self: flex-start;
	}

	@media (max-width: 700px) {
		.write {
			padding-inline: 15px;
		}

		.new {
			padding: 16px;
		}
	}
</style>
