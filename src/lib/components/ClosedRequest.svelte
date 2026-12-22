<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhance } from '$app/forms';
	import IconClosed from '@tabler/icons-svelte/icons/circle-check';
	import { getI18n } from '#lib/i18n/context.ts';

	// In the place of the reply box, once a request is over.
	interface Props {
		/** Who closed it, or that this person just did. */
		words: string;
		/** Who can open it again, and until when. */
		until: string | undefined;
		action: string;
		send: SubmitFunction;
		/** They just closed it. */
		just: boolean;
		/** They can open it again. */
		may: boolean;
	}
	let { words, until, action, send, just, may }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.requests);

	let whole: HTMLDivElement;
	/** The button that closed it is gone. */
	export function focus() {
		whole.focus();
	}
</script>

<div bind:this={whole} class="closed" tabindex="-1">
	<IconClosed size={20} aria-hidden="true" />
	<p>{words} {until ?? ''}</p>
	{#if may}
		<form method="POST" {action} use:enhance={send}>
			{#if just}
				<button class="text-link">{t.undo}</button>
			{:else}
				<button class="button quiet">{t.reopen}</button>
			{/if}
		</form>
	{/if}
</div>

<style>
	.closed {
		display: flex;
		align-items: center;
		gap: 10px;
		padding-top: 20px;
		border-top: 1px solid var(--divider);
	}

	.closed:focus {
		outline: none;
	}

	.closed > :global(svg) {
		color: var(--success);
	}

	p {
		flex: 1 1 0;
		min-width: 0;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}

	.button {
		min-height: 44px;
		padding-inline: 20px;
	}

	@media (max-width: 700px) {
		.closed {
			flex-wrap: wrap;
			align-items: flex-start;
		}

		.closed > :global(svg) {
			margin-top: 2px;
		}

		form {
			flex: 1 1 100%;
		}
	}
</style>
