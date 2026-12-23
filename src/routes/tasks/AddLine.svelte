<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import IconAdd from '@tabler/icons-svelte/icons/plus';
	import { LONGEST_TITLE } from '#lib/board.ts';

	// One line: its title and Enter, and it is there. The rest is said later, on its page.
	interface Props {
		id: string;
		label: string;
		example: string;
		/** The button, for who has no Enter key. */
		button: string;
		send: SubmitFunction;
	}
	let { id, label, example, button, send }: Props = $props();

	let title = $state('');
	const add: SubmitFunction = (input) => {
		const done = send(input);
		return async (answered) => {
			if (answered.result.type === 'success') title = '';
			await (
				await done
			)?.(answered);
		};
	};
</script>

<form method="POST" action="?/add" use:enhance={add}>
	<IconAdd size={20} aria-hidden="true" />
	<input
		{id}
		name="title"
		bind:value={title}
		maxlength={LONGEST_TITLE}
		placeholder={example}
		aria-label={label}
		autocomplete="off"
		enterkeyhint="done"
		required
	/>
	{#if title.trim()}<button class="text-link">{button}</button>{/if}
	<noscript><button class="text-link">{button}</button></noscript>
</form>

<style>
	form {
		position: relative;
		display: flex;
		align-items: center;
	}

	form > :global(svg) {
		position: absolute;
		left: 14px;
		color: var(--text-3);
		pointer-events: none;
	}

	input {
		width: 100%;
		min-width: 0;
		height: 48px;
		padding-inline: 44px 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
		text-overflow: ellipsis;
	}

	input:hover {
		border-color: var(--border-hover);
	}

	input:focus {
		border-color: var(--violet);
	}

	input::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	button {
		position: absolute;
		right: 10px;
		padding-inline: 8px;
	}
</style>
