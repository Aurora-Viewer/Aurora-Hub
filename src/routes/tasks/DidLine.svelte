<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';

	// What the last button did, or why it did not. It stays in view: what it is about may be far down the
	// page, or not there any more.
	interface Props {
		said: string | undefined;
		why: string | undefined;
		/** What one can do about it, like Undo. */
		children?: Snippet;
	}
	let { said, why, children }: Props = $props();
</script>

<div class="did" class:empty={!said && !why}>
	<div class="result" role="status">
		{#if said}
			<p><IconDone size={20} aria-hidden="true" />{said}</p>
			{@render children?.()}
		{/if}
	</div>
	{#if why}
		<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{why}</p>
	{/if}
</div>

<style>
	.did {
		position: sticky;
		bottom: 16px;
		z-index: 1;
		width: fit-content;
		max-width: 100%;
		margin-top: 24px;
		padding: 4px 16px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	/* What reads it out has to be there before the words. */
	.did.empty {
		position: absolute;
		border: 0;
		background: transparent;
	}
</style>
