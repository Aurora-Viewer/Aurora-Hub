<script lang="ts">
	import IconAway from '@tabler/icons-svelte/icons/cloud-off';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconMerged from '@tabler/icons-svelte/icons/git-merge';
	import IconReview from '@tabler/icons-svelte/icons/git-pull-request';
	import IconPlanned from '@tabler/icons-svelte/icons/calendar';
	import { refreshAll } from '$app/navigation';
	import { postAddress, releasesAddress } from '#lib/address.ts';
	import { ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { KIND_ICONS } from '#lib/components/looks.ts';
	import Tabs from '#lib/components/Tabs.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { pullsOnGitHub, SHOWS } from '#lib/releases.ts';
	import type { PageProps } from './$types';
	import NextRelease from './NextRelease.svelte';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.releases);

	const changes = $derived(data.github.is === 'known' ? data.github.changes : undefined);
	const lists = $derived({ ...changes, planned: data.planned });
	const pulls = $derived(data.shows === 'planned' ? undefined : changes?.[data.shows]);
	const more = $derived(
		(pulls?.newest.length ?? (data.shows === 'planned' ? data.planned.count : 0)) > data.rows
	);
	const LOOKS = {
		merged: { icon: IconMerged, color: 'var(--violet-text)' },
		review: { icon: IconReview, color: 'var(--success)' },
		planned: { icon: IconPlanned, color: 'var(--indigo)' }
	};
	const look = $derived(LOOKS[data.shows]);

	// The page showed what GitHub said last. What it says now comes in its place.
	const later = $derived(data.later);
	$effect(() => {
		let isHere = true;
		void later?.then(() => (isHere ? refreshAll() : undefined));
		return () => (isHere = false);
	});
</script>

<svelte:head>
	<title>{i18n.t.teamPages.releases} · {i18n.t.siteName}</title>
</svelte:head>

<h1>{i18n.t.teamPages.releases}</h1>

<NextRelease
	cycle={data.cycle}
	zone={data.zone}
	known={data.known}
	plan={data.plan}
	release={changes?.release}
	beta={changes?.beta}
	at={data.now}
/>

<Tabs
	label={t.what}
	tabs={SHOWS.map((one) => ({
		name: t.shows[one],
		address: releasesAddress(one),
		count: lists[one]?.count,
		here: one === data.shows
	}))}
/>

{#if data.shows !== 'planned' && data.github.is === 'known' && data.github.old}
	<p class="old" role="status">
		<IconAway size={20} aria-hidden="true" />
		{t.old(i18n.t.ago(new Date(data.github.changes.at), data.now))}
	</p>
{/if}

{#snippet line(by: string | null, at: Date)}
	<span class="by">{by ?? ''}</span>
	<span class="at">{i18n.t.ago(at, data.now)}</span>
{/snippet}

{#if data.shows === 'planned' && data.planned.count > 0}
	<ul>
		{#each data.planned.newest as post (post.id)}
			{@const Icon = KIND_ICONS[post.kind]}
			<li>
				<Icon size={20} color={look.color} aria-hidden="true" />
				<a class="title" href={postAddress(post)}>{post.title}</a>
				{@render line(post.by, post.at)}
			</li>
		{/each}
	</ul>
{:else if pulls && pulls.newest.length > 0}
	{@const Icon = look.icon}
	<ul>
		{#each pulls.newest.slice(0, data.rows) as { number, title, address, by, at } (number)}
			<li>
				<Icon size={20} color={look.color} aria-hidden="true" />
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- on GitHub -->
				<a class="title" href={address} target="_blank" rel="external noopener">{title}</a>
				{@render line(by, new Date(at))}
			</li>
		{/each}
	</ul>
{:else if data.shows !== 'planned' && data.github.is === 'none'}
	<EmptyList icon={IconGitHub} title={t.unconnected} text={t.unconnectedHint} />
{:else if data.shows !== 'planned' && data.github.is === 'silent'}
	<EmptyList icon={IconAway} title={t.silent} text={t.silentHint} />
{:else}
	<EmptyList icon={look.icon} title={t.empty[data.shows]} text={t.emptyHint[data.shows]} />
{/if}

{#if more || (pulls && pulls.newest.length > 0)}
	<div class="after">
		{#if more}
			<a
				class="button quiet"
				href={releasesAddress(data.shows, data.rows + ROWS_PER_PAGE)}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{i18n.t.board.showMore}
			</a>
		{/if}
		{#if changes && data.shows !== 'planned'}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- on GitHub -->
			<a
				class="text-link"
				href={pullsOnGitHub(changes, data.shows)}
				target="_blank"
				rel="external noopener"
			>
				<IconGitHub size={20} aria-hidden="true" />{t.all}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/if}
	</div>
{/if}

<style>
	ul {
		margin-top: -8px;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 20px minmax(0, 1fr) 180px 140px;
		align-items: baseline;
		gap: 4px 16px;
		padding-block: 13px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	li > :global(svg) {
		align-self: start;
		margin-top: 3px;
	}

	.title {
		color: var(--text);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.by,
	.at {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.by {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.at {
		text-align: right;
	}

	.old {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		margin-bottom: 20px;
		color: var(--text-2);
		font-size: 15px;
	}

	.old > :global(svg) {
		flex: none;
		margin-top: 3px;
	}

	.after {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 24px;
		margin-top: 24px;
	}

	/* Who and when go under the title. */
	@media (max-width: 700px) {
		li {
			grid-template-columns: 20px auto minmax(0, 1fr);
			gap: 2px 12px;
		}

		.title {
			grid-column: 2 / -1;
		}

		.by {
			grid-column: 2;
		}

		.by:empty {
			display: none;
		}

		.at {
			grid-column: auto / span 1;
			text-align: left;
		}

		.by:empty + .at {
			grid-column: 2 / -1;
		}
	}
</style>
