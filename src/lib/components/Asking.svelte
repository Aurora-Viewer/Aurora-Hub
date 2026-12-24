<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import type { ResolvedPathname } from '$app/types';
	import { getI18n } from '#lib/i18n/context.ts';

	// A second question, in place, for what cannot be undone. Escape is "Cancel".
	interface Props {
		question: string;
		yes: string;
		/** It takes nothing away: its button is not red. */
		safe?: boolean;
		action: string;
		send: SubmitFunction;
		/** The page without the question, for who has no JavaScript. */
		cancel: ResolvedPathname;
		/** Takes the question away, and puts the focus back where it was. */
		oncancel: () => void;
		/** What the form says besides. */
		children?: Snippet;
		/** Something else it can do, under its buttons. */
		besides?: Snippet;
	}
	let {
		question,
		yes,
		safe = false,
		action,
		send,
		cancel,
		oncancel,
		children,
		besides
	}: Props = $props();
	const i18n = getI18n();

	let whole = $state<HTMLElement>();
	// It took the place of the link that was pressed.
	$effect(() => whole?.focus());

	function cancelOnEscape(event: KeyboardEvent) {
		if (event.key === 'Escape') oncancel();
	}
</script>

<svelte:window onkeydown={cancelOnEscape} />

<div bind:this={whole} class="asking" role="group" aria-labelledby="asking" tabindex="-1">
	<p id="asking">{question}</p>
	<form method="POST" {action} use:enhance={send}>
		{@render children?.()}
		<button class="button" class:destroy={!safe}>{yes}</button>
		<a
			class="text-link"
			href={cancel}
			onclick={(event) => {
				event.preventDefault();
				oncancel();
			}}
		>
			{i18n.t.profile.cancel}
		</a>
		{#if besides}<div>{@render besides()}</div>{/if}
	</form>
</div>

<style>
	.asking {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 8px;
	}

	.asking:focus-visible {
		outline: none;
	}

	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
	}

	form > div {
		flex-basis: 100%;
	}

	.button {
		min-height: 48px;
		font-size: 16px;
	}
</style>
