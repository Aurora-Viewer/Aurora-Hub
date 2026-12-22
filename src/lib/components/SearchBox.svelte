<script lang="ts">
	import { untrack } from 'svelte';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconSearch from '@tabler/icons-svelte/icons/search';
	import IconClear from '@tabler/icons-svelte/icons/x';
	import type { ResolvedPathname } from '$app/types';
	import { LONGEST_SEARCH } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// What is looked for in a list, and a menu beside it. Both live in the address.
	interface Props {
		/** What they are, as the address has it. */
		search: { text: string; choice: string };
		label: string;
		example: string;
		hint: string;
		menu: { name: string; label: string; choices: { value: string; label: string }[] };
		address: (text: string, choice: string) => ResolvedPathname;
	}
	let { search, label, example, hint, menu, address }: Props = $props();
	const i18n = getI18n();

	// What the person sees in the two fields. The address follows it, not the other way round:
	// a slow answer never takes back the letters typed meanwhile.
	let text = $state(untrack(() => search.text));
	let choice = $state(untrack(() => search.choice));
	let field: HTMLInputElement;
	let waiting: ReturnType<typeof setTimeout> | undefined;

	// They went to one of those they see before the search came: it must not bring them back.
	beforeNavigate(() => {
		clearTimeout(waiting);
	});
	afterNavigate(({ type }) => {
		if (type === 'goto') return;
		if (type === 'enter') {
			// It was typed before the page was ready.
			if (text !== search.text || choice !== search.choice) show();
			return;
		}
		clearTimeout(waiting);
		text = search.text;
		choice = search.choice;
	});

	function show() {
		clearTimeout(waiting);
		// A search in progress is one step back in the history, not one per letter.
		void goto(address(text.trim(), choice), { replace: true, reset: false });
	}

	function showSoon() {
		clearTimeout(waiting);
		waiting = setTimeout(show, 250);
	}
</script>

<!-- Without JavaScript, Enter sends the same address. -->
<form
	role="search"
	onsubmit={(event) => {
		event.preventDefault();
		show();
	}}
>
	<div class="field">
		<IconSearch size={24} aria-hidden="true" />
		<input
			bind:this={field}
			bind:value={text}
			type="search"
			name="q"
			autocomplete="off"
			maxlength={LONGEST_SEARCH}
			placeholder={example}
			aria-label={label}
			aria-describedby="search-hint"
			oninput={showSoon}
		/>
		{#if text}
			<button
				type="button"
				aria-label={i18n.t.board.clearSearch}
				onclick={() => {
					text = '';
					field.focus();
					show();
				}}
			>
				<IconClear size={22} aria-hidden="true" />
			</button>
		{/if}
	</div>
	<div class="under">
		<p id="search-hint">{hint}</p>
		<label>
			{menu.label}
			<select name={menu.name} bind:value={choice} onchange={show}>
				{#each menu.choices as { value, label } (value)}
					<option {value}>{label}</option>
				{/each}
			</select>
			<IconDown size={18} aria-hidden="true" />
		</label>
	</div>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.field {
		position: relative;
		display: flex;
		align-items: center;
	}

	.field > :global(svg) {
		position: absolute;
		left: 20px;
		color: var(--text-3);
		pointer-events: none;
	}

	input {
		width: 100%;
		height: 64px;
		padding: 0 64px 0 60px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 19px;
	}

	input:focus {
		border-color: var(--violet);
	}

	input::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	input::-webkit-search-cancel-button {
		appearance: none;
	}

	button {
		position: absolute;
		right: 10px;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	button:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.under {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 24px;
	}

	p {
		flex: 1 1 280px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	label {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		margin: 0 -8px 0 auto;
		padding: 0 8px 0 12px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		cursor: pointer;
	}

	label:hover {
		background: var(--surface-2);
	}

	label > :global(svg) {
		position: absolute;
		right: 8px;
		pointer-events: none;
	}

	select {
		appearance: none;
		min-height: 44px;
		padding: 0 26px 0 0;
		border: 0;
		background: transparent;
		color: var(--text);
		font-weight: 600;
		cursor: pointer;
	}

	option {
		background: var(--surface);
	}

	@media (max-width: 700px) {
		input {
			padding-left: 52px;
			font-size: 17px;
		}

		.field > :global(svg) {
			left: 16px;
		}
	}
</style>
