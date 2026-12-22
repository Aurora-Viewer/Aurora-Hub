<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import type { ResolvedPathname } from '$app/types';
	import type { Ask } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// A second question, in place, for what cannot be undone. Escape is "Cancel".
	interface Props {
		/** What is asked: the link that asks for it is "ask-" and this. */
		about: Ask;
		question: string;
		yes: string;
		action: string;
		cancel: ResolvedPathname;
		send: SubmitFunction;
	}
	let { about, question, yes, action, cancel, send }: Props = $props();
	const i18n = getI18n();

	let whole = $state<HTMLElement>();
	// It took the place of the link that was pressed.
	$effect(() => whole?.focus());

	async function leave() {
		await goto(cancel, { replace: true, reset: false });
		await tick();
		document.getElementById(`ask-${about}`)?.focus();
	}
	function cancelOnEscape(event: KeyboardEvent) {
		if (event.key === 'Escape') void leave();
	}
</script>

<svelte:window onkeydown={cancelOnEscape} />

<div bind:this={whole} class="asking" role="group" aria-labelledby="asking" tabindex="-1">
	<p id="asking">{question}</p>
	<form method="POST" {action} use:enhance={send}>
		<button class="button destroy">{yes}</button>
		<a
			class="text-link"
			href={cancel}
			onclick={(event) => {
				event.preventDefault();
				void leave();
			}}
		>
			{i18n.t.profile.cancel}
		</a>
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

	.button {
		min-height: 48px;
		font-size: 16px;
	}
</style>
