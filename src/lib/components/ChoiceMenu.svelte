<script lang="ts">
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import type { Snippet } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';

	// A menu that saves what is chosen in it. Without JavaScript, a button does.
	interface Props {
		id: string;
		name: string;
		/** What it is today. */
		value: string;
		choices: { value: string; label: string }[];
		/** Its name, or the element that says it. */
		label?: string;
		labelledby?: string;
		describedby?: string;
		save: string;
		action: string;
		send: SubmitFunction;
		/** The value of a fact, on a line of its own: no frame (.fact in app.css). */
		plain?: boolean;
		/** What the form says besides. */
		children?: Snippet;
	}
	let {
		id,
		name,
		value,
		choices,
		label,
		labelledby,
		describedby,
		save,
		action,
		send,
		plain = false,
		children
	}: Props = $props();

	let form: HTMLFormElement | undefined;
	let chosen = $derived(value);
	let sent: string | undefined;
	let byKey = false;
	let waiting: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(waiting));

	function submit() {
		clearTimeout(waiting);
		waiting = undefined;
		if (sent === undefined && chosen !== value) form?.requestSubmit();
	}

	/** On a closed menu, each press of an arrow chooses: only the last one counts. */
	function submitSoon() {
		clearTimeout(waiting);
		if (byKey) waiting = setTimeout(submit, 800);
		else submit();
	}

	const enhanced: SubmitFunction = (input) => {
		sent = chosen;
		const done = send(input);
		return async (answered) => {
			await (
				await done
			)?.(answered);
			// The page may show something else in its place by now.
			if (!form) return;
			const changedMeanwhile = chosen !== sent;
			sent = undefined;
			if (changedMeanwhile) submit();
			// What it is now, which is not what was chosen when the hub refused.
			else chosen = value;
		};
	};
</script>

<form bind:this={form} class:plain method="POST" {action} use:enhance={enhanced}>
	{@render children?.()}
	<span class="menu">
		<!-- A browser that fills in a page again must not choose for them. -->
		<select
			class:none={!chosen}
			{id}
			{name}
			bind:value={chosen}
			autocomplete="off"
			aria-label={label}
			aria-labelledby={labelledby}
			aria-describedby={describedby}
			onkeydown={() => (byKey = true)}
			onpointerdown={() => (byKey = false)}
			onchange={submitSoon}
			onblur={() => waiting && submit()}
		>
			{#each choices as { value, label } (value)}
				<option {value}>{label}</option>
			{/each}
		</select>
		<IconDown size={20} aria-hidden="true" />
	</span>
	<noscript><button class="button quiet">{save}</button></noscript>
</form>

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.menu {
		position: relative;
		flex: 1 1 auto;
		display: flex;
		align-items: center;
	}

	.menu > :global(svg) {
		position: absolute;
		right: 14px;
		color: var(--text-2);
		pointer-events: none;
	}

	select {
		appearance: none;
		width: 100%;
		min-height: 48px;
		padding: 0 44px 0 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
		text-overflow: ellipsis;
		cursor: pointer;
	}

	select:hover {
		border-color: var(--border-hover);
	}

	option {
		background: var(--surface);
	}

	.plain {
		grid-column: 2 / -1;
		min-width: 0;
	}

	/* Its words start and end where those of the other facts do. */
	.plain .menu {
		margin-inline: -10px;
	}

	.plain .menu > :global(svg) {
		right: 10px;
		color: var(--text-3);
	}

	.plain select {
		min-height: 46px;
		padding: 0 36px 0 10px;
		border-color: transparent;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text);
		font-size: 15px;
		font-weight: 600;
	}

	.plain .none {
		color: var(--text-3);
		font-weight: 400;
	}

	.plain select:hover {
		border-color: transparent;
		background: var(--surface-2);
	}

	/* A phone zooms in on a menu with smaller words. */
	@media (pointer: coarse) {
		.plain select {
			font-size: 16px;
		}
	}
</style>
