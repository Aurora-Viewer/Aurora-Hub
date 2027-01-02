<script lang="ts">
	import IconNamed from '@tabler/icons-svelte/icons/at';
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
		pullsAddress,
		requestsAddress,
		taskAddress,
		testAddress
	} from '#lib/address.ts';
	import type { BellLine, FeedNews, News, TaskWhat, TestNews } from '#lib/bell.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LOOKS, PULL_LOOKS, VERDICT_LOOKS, type Look } from './looks.ts';

	// One line of news: the bell has them all, and NewsPopup.svelte the ones that just came.
	interface Props {
		row: BellLine;
		at: Date;
		onclick?: (event: MouseEvent) => void;
	}
	let { row, at, onclick }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.bell);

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
		named: { icon: IconNamed, color: 'var(--violet-text)' },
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
		named: LOOKS_LIKE.named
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

	const { address, look, words } = $derived(read(row));
	const Icon = $derived(look.icon);
</script>

<a href={address} class:unread={row.unread} {onclick}>
	<span class="icon" style:color={look.color}>
		<Icon size={20} aria-hidden="true" />
	</span>
	<span class="text">
		<span class="title">{row.title || i18n.t.feed.picture}</span>
		<span class="news">{words}</span>
		<time datetime={row.at.toISOString()}>{i18n.t.ago(row.at, at)}</time>
	</span>
</a>

<style>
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
</style>
