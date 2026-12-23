<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import { getI18n } from '#lib/i18n/context.ts';

	// Someone else changed the same thing meanwhile. Nothing goes over it by itself.
	interface Props {
		onmine: () => void;
		ontheirs: () => void;
		/** What they wrote. */
		children?: Snippet;
	}
	let { onmine, ontheirs, children }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog.changedBy);
</script>

<div class="changed" role="alert">
	<p class="title"><IconAlert size={20} aria-hidden="true" />{t.title}</p>
	<p class="hint">{t.hint}</p>
	<div class="buttons">
		<button type="button" class="button quiet" onclick={onmine}>{t.mine}</button>
		<button type="button" class="button quiet" onclick={ontheirs}>{t.theirs}</button>
	</div>
	{#if children}
		<details>
			<summary>{t.see}<IconDown size={20} aria-hidden="true" /></summary>
			{@render children()}
		</details>
	{/if}
</div>

<style>
	.changed {
		padding: 20px 24px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.title {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--amber);
		font-weight: 600;
	}

	.title :global(svg) {
		margin-top: 3px;
	}

	.hint {
		color: var(--text-2);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin-top: 16px;
	}

	.button {
		min-height: 48px;
		font-size: 16px;
	}

	/* The button of the form does it. */
	@media (scripting: none) {
		.buttons,
		.hint {
			display: none;
		}
	}

	details {
		margin-top: 12px;
	}

	summary {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		color: var(--teal);
		font-size: 16px;
		font-weight: 600;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	details[open] > summary > :global(svg) {
		transform: rotate(180deg);
	}
</style>
