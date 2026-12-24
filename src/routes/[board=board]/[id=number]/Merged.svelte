<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import IconMerge from '@tabler/icons-svelte/icons/git-merge';
	import type { Answer, Kind } from '#lib/board.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { MergedPost } from '#lib/moderation.ts';
	import { whoPosted } from '#lib/signed.ts';
	import { stay } from '#lib/stay.ts';

	// The posts that said the same and are part of this one now.
	interface Props {
		kind: Kind;
		merged: MergedPost[];
		now: Date;
		ondone: (answer: Answer | undefined) => void;
		/** The last one went back to its own page. */
		onempty: () => void;
	}
	let { kind, merged, now, ondone, onempty }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.post);
	let summary = $state<HTMLElement>();

	function undone(answer: Answer | undefined) {
		ondone(answer);
		// Its button is gone with it.
		void tick().then(() => (merged.length === 0 ? onempty() : summary?.focus()));
	}
</script>

<details>
	<summary bind:this={summary}>
		<IconMerge size={20} aria-hidden="true" />{t.merged[kind](merged.length)}
	</summary>
	<p class="hint">{t.mergedHint}</p>
	<ul>
		{#each merged as one (one.id)}
			<li>
				<div>
					<p>{one.title}</p>
					<MetaLine>
						<span>{whoPosted(i18n.t, one)}</span>
						<time datetime={one.createdAt.toISOString()}>{i18n.t.ago(one.createdAt, now)}</time>
					</MetaLine>
				</div>
				{#if one.undo}
					<form method="POST" action="?/unmerge" use:enhance={stay(undone)}>
						<input type="hidden" name="decision" value={one.undo} />
						<button class="text-link" aria-label="{i18n.t.moderation.undo}: {one.title}">
							{i18n.t.moderation.undo}
						</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
</details>

<style>
	details {
		margin-top: 8px;
	}

	summary {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		color: var(--teal);
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}

	summary:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	ul {
		margin-top: 8px;
	}

	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding-block: 10px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	li > div {
		min-width: 0;
	}

	li p {
		font-size: 16px;
		line-height: 24px;
	}

	form {
		flex: none;
	}
</style>
