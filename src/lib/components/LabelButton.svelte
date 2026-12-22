<script lang="ts">
	import IconLocked from '@tabler/icons-svelte/icons/lock';
	import type { Label } from '#lib/labels.ts';

	// A label to press: on or off. It sends its form. A field called "remove" would take the place of
	// the function of that name, and the page could not take the form away any more.
	interface Props {
		label: Label;
		on: boolean;
		/** Not for this person, or not now. */
		locked?: boolean;
	}
	let { label, on, locked = false }: Props = $props();
</script>

<button
	name={on ? 'take-off' : 'put-on'}
	value={label.id}
	aria-pressed={on}
	aria-disabled={locked}
	onclick={(event) => {
		if (locked) event.preventDefault();
	}}
>
	{#if locked}
		<IconLocked size={14} aria-hidden="true" />
	{:else}
		<span class="dot" style:background="var(--{label.colour})" aria-hidden="true"></span>
	{/if}
	{label.name}
</button>

<style>
	button {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 36px;
		padding: 4px 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		cursor: pointer;
	}

	button:hover {
		border-color: var(--border-hover);
		color: var(--text);
	}

	button[aria-pressed='true'] {
		border-color: var(--violet);
		background: var(--violet-soft);
		color: var(--text);
		font-weight: 600;
	}

	button[aria-disabled='true'] {
		cursor: not-allowed;
	}

	.dot {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}
</style>
