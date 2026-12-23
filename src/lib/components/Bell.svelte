<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import IconNamed from '@tabler/icons-svelte/icons/at';
	import IconBell from '@tabler/icons-svelte/icons/bell';
	import IconPublished from '@tabler/icons-svelte/icons/circle-check';
	import IconRejected from '@tabler/icons-svelte/icons/eye-off';
	import IconMerged from '@tabler/icons-svelte/icons/git-merge';
	import IconHelp from '@tabler/icons-svelte/icons/help-circle';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import IconRequest from '@tabler/icons-svelte/icons/mail';
	import IconUser from '@tabler/icons-svelte/icons/user';
	import IconMessage from '@tabler/icons-svelte/icons/message';
	import IconTest from '@tabler/icons-svelte/icons/test-pipe';
	import IconThumb from '@tabler/icons-svelte/icons/thumb-up';
	import {
		feedAddress,
		inboxAddress,
		postAddress,
		profileAddress,
		pullsAddress,
		requestsAddress,
		taskAddress,
		testAddress
	} from '#lib/address.ts';
	import {
		BELL,
		type BellLine,
		type FeedNews,
		type News,
		type TaskWhat,
		type TestNews
	} from '#lib/bell.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { tellRead } from '#lib/read.ts';
	import { LOOKS, PULL_LOOKS, VERDICT_LOOKS, type Look } from './looks.ts';
	import Popup from './Popup.svelte';

	// What happened to the posts someone follows, to their private requests, to their pull requests, to
	// the tasks they have, to the tests that ask for them and on the wall of the team: one line for each
	// (docs/SPEC.md, section 10).
	let { rows, at }: { rows: BellLine[]; at: Date } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.bell);

	const fresh = $derived(rows.filter((row) => row.unread));
	const groups = $derived(
		[
			{ title: t.fresh, rows: fresh },
			{ title: t.earlier, rows: rows.filter((row) => !row.unread) }
		].filter((group) => group.rows.length > 0)
	);

	/** Everything was read a moment ago, and since when before that. */
	let undo = $state<{ before: Date | null }>();
	async function readAll() {
		undo = await tellRead({ at });
	}
	async function takeBack() {
		if (undo) await tellRead({ at: undo.before });
		undo = undefined;
	}

	const LOOKS_LIKE: Record<Exclude<News['what'], 'status'> | TaskWhat['what'], Look> = {
		rejected: { icon: IconRejected, color: 'var(--text-3)' },
		hidden: { icon: IconRejected, color: 'var(--text-3)' },
		assigned: { icon: IconUser, color: 'var(--violet-text)' },
		highlighted: { icon: IconHighlight, color: 'var(--highlight)' },
		question: { icon: IconHelp, color: 'var(--violet-text)' },
		beta: LOOKS.fixed,
		merged: { icon: IconMerged, color: 'var(--violet-text)' },
		published: { icon: IconPublished, color: 'var(--success)' },
		helped: { icon: IconThumb, color: 'var(--success)' },
		update: { icon: IconMessage, color: 'var(--text-2)' },
		answer: { icon: IconMessage, color: 'var(--text-2)' },
		commented: { icon: IconMessage, color: 'var(--text-2)' }
	};
	const STEP_OF = {
		approved: 'approved',
		changes: 'unchanged',
		comment: 'answered',
		merged: 'merged'
	} as const;
	const REQUEST: Look = { icon: IconRequest, color: 'var(--violet-text)' };
	const FEED: Record<FeedNews['what'], Look> = {
		commented: { icon: IconMessage, color: 'var(--violet-text)' },
		named: { icon: IconNamed, color: 'var(--violet-text)' }
	};
	const ASKED: Look = { icon: IconTest, color: 'var(--violet-text)' };
	const TEST: Record<TestNews['what'], Look> = {
		asked: ASKED,
		again: ASKED,
		failed: VERDICT_LOOKS.failed,
		passed: VERDICT_LOOKS.passed
	};
	const lookOf = (news: News | TaskWhat | undefined) =>
		news?.what === 'status' ? LOOKS[news.status] : LOOKS_LIKE[news?.what ?? 'update'];

	/** Where a line leads, what it looks like and what it says. */
	function read(row: BellLine) {
		if (row.kind === 'request') {
			const address = row.what === 'answered' ? requestsAddress(row.id) : inboxAddress({}, row.id);
			return { address, look: REQUEST, words: i18n.t.requests.news[row.what](row.by) };
		}
		if (row.kind === 'pull') {
			const { said, someone, wasMerged } = i18n.t.pulls;
			const words = row.what === 'merged' ? wasMerged : said[row.what](row.by ?? someone);
			return { address: pullsAddress(row.id), look: PULL_LOOKS[STEP_OF[row.what]], words };
		}
		if (row.kind === 'feed') {
			const words = i18n.t.feed.news[row.what](row.by ?? i18n.t.comments.deleted);
			return { address: feedAddress({ post: row.id }), look: FEED[row.what], words };
		}
		if (row.kind === 'task') {
			const words = row.news.map(i18n.t.tasks.news).join(' · ');
			return { address: taskAddress(row.id), look: lookOf(row.news[0]), words };
		}
		if (row.kind === 'test') {
			const words = i18n.t.tests.news[row.what](row.by ?? i18n.t.comments.deleted);
			return { address: testAddress(row.id), look: TEST[row.what], words };
		}
		const { kind } = row;
		const words = row.news.map((one) => t.news(kind, one)).join(' · ');
		return { address: postAddress(row), look: lookOf(row.news[0]), words };
	}

	// Something may have happened while they were elsewhere.
	const EVERY = 60_000;
	onMount(() => {
		const look = () => {
			if (document.visibilityState === 'visible') void invalidate(BELL);
		};
		const timer = setInterval(look, EVERY);
		document.addEventListener('visibilitychange', look);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', look);
		};
	});
</script>

<Popup id="bell" label={t.button(fresh.length)} width={400} sheet>
	{#snippet face()}
		<IconBell size={22} aria-hidden="true" />
		{#if fresh.length > 0}
			<span class="count" aria-hidden="true">{fresh.length > 9 ? '9+' : fresh.length}</span>
		{/if}
	{/snippet}

	<div class="top">
		<h2>{t.title}</h2>
		<div class="read">
			<p role="status">{undo && fresh.length === 0 ? t.allRead : ''}</p>
			{#if fresh.length > 0}
				<button class="text-link" type="button" onclick={readAll}>{t.readAll}</button>
			{:else if undo}
				<button class="text-link" type="button" onclick={takeBack}>{t.undo}</button>
			{/if}
		</div>
	</div>
	{#each groups as group (group.title)}
		<h3>{group.title}</h3>
		<ul>
			{#each group.rows as row (`${row.kind} ${String(row.id)}`)}
				{@const { address, look, words } = read(row)}
				{@const Icon = look.icon}
				<li>
					<a href={address} class:unread={row.unread}>
						<span class="icon" style:color={look.color}>
							<Icon size={20} aria-hidden="true" />
						</span>
						<span class="text">
							<span class="title">{row.title || i18n.t.feed.picture}</span>
							<span class="news">{words}</span>
							<time datetime={row.at.toISOString()}>{i18n.t.ago(row.at, at)}</time>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="none"><strong>{t.none}</strong> {t.noneHint}</p>
	{/each}
	{#if rows.length > 0}
		<a class="text-link all" href={profileAddress('following')}>{t.all}</a>
	{/if}
</Popup>

<style>
	.count {
		position: absolute;
		top: 2px;
		right: 0;
		min-width: 22px;
		padding-inline: 5px;
		border: 2px solid var(--bg);
		border-radius: 999px;
		background: var(--primary);
		color: var(--on-primary);
		font-size: 14px;
		line-height: 18px;
		font-weight: 700;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.all {
		margin-left: 12px;
		font-size: 16px;
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 16px;
		padding-inline: 12px;
	}

	h2 {
		font-size: 17px;
		line-height: 44px;
	}

	.read {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--text-2);
		font-size: 15px;
	}

	.read .text-link {
		font-size: 15px;
	}

	h3 {
		padding: 12px 12px 4px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	a {
		display: flex;
		gap: 12px;
		padding: 10px 12px;
		border-radius: var(--radius);
		color: var(--text-2);
		white-space: normal;
	}

	a:hover {
		background: var(--surface-2);
		text-decoration: none;
	}

	.icon {
		flex: none;
		margin-top: 1px;
	}

	.text {
		min-width: 0;
		flex: 1;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0 12px;
		font-size: 15px;
		line-height: 22px;
	}

	.title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.unread .title {
		color: var(--text);
		font-weight: 600;
	}

	.news {
		grid-row: 2;
		grid-column: 1 / -1;
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	time {
		color: var(--text-3);
		font-size: 14px;
	}

	.none {
		padding: 8px 12px 16px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		white-space: normal;
	}

	.none strong {
		color: var(--text);
		font-weight: 600;
	}
</style>
