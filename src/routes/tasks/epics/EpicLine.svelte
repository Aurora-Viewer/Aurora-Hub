<script lang="ts">
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import { epicAddress } from '#lib/address.ts';
	import Photo from '#lib/components/Photo.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { EpicRow } from '#lib/tasks.ts';
	import EpicProgress from './EpicProgress.svelte';

	// One epic in the list: what it is, who answers for it and how far it is.
	let { epic, me, now }: { epic: EpicRow; me: string; now: Date } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.epics);
	const meta = $derived([
		...(epic.closedAt ? [t.closedOn(i18n.t.day(epic.closedAt, now))] : []),
		...(epic.release ? [epic.release] : []),
		...epic.labels
	]);
</script>

<article class:highlight={epic.highlight} aria-labelledby="epic-{epic.id}">
	<div class="what">
		<!-- The link covers the whole row. -->
		<h3 id="epic-{epic.id}"><a href={epicAddress(epic.id)}>{epic.title}</a></h3>
		{#if epic.highlight}
			<p class="important">
				<IconHighlight size={16} aria-hidden="true" />
				<span><strong>{i18n.t.work.highlight.tag}</strong> {epic.highlight.why}</span>
			</p>
		{/if}
		{#if meta.length > 0}<p class="meta">{meta.join(' · ')}</p>{/if}
	</div>
	{#if epic.owner}
		{@const { id, username, photo } = epic.owner}
		<div class="owner">
			<Photo {username} {photo} mine={id === me} small />
			<span><span class="read-out">{t.owner}</span> {username}</span>
		</div>
	{/if}
	{#if epic.total > 0 || !epic.closedAt}
		<div class="progress"><EpicProgress {epic} /></div>
	{/if}
</article>

<style>
	article {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 220px 220px;
		align-items: center;
		gap: 8px 24px;
		padding: 16px;
		border-radius: var(--radius-card);
		transition: background-color 0.12s;
	}

	article:hover {
		background: var(--surface);
	}

	.highlight,
	.highlight:hover {
		box-shadow: inset 0 0 0 2px var(--highlight);
		background: var(--highlight-soft);
	}

	.what {
		min-width: 0;
	}

	h3 {
		font-size: 17px;
		line-height: 24px;
		overflow-wrap: anywhere;
	}

	h3 a {
		color: var(--text);
	}

	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius-card);
	}

	article:hover h3 a {
		text-decoration: underline;
	}

	h3 a:focus-visible {
		outline: none;
	}

	h3 a:focus-visible::after {
		outline: 3px solid var(--focus);
		outline-offset: -3px;
	}

	.meta {
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		overflow-wrap: anywhere;
	}

	.important {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		font-size: 15px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.important > :global(svg) {
		margin-top: 3px;
	}

	.important > :global(svg),
	.important strong {
		color: var(--highlight);
	}

	.owner {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 15px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.progress {
		grid-column: 3;
	}

	@media (max-width: 900px) {
		article {
			grid-template-columns: minmax(0, 1fr);
		}

		.progress {
			grid-column: 1;
		}
	}
</style>
