<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconSearch from '@tabler/icons-svelte/icons/search';
	import type { ResolvedPathname } from '$app/types';
	import { LONGEST_SEARCH } from '#lib/board.ts';

	// What finds some of a list of the team: words, and a menu beside them. Both live in the address.
	interface Props {
		/** What they are, as the address has it. */
		search: { text: string; only: string };
		/** What the field is for, and what it says while it is empty. */
		label: string;
		example: string;
		menu: string;
		address: (text: string, only: string) => ResolvedPathname;
		/** The options of the menu. */
		children: Snippet;
		/** What the address says besides, without JavaScript. */
		more?: Snippet;
	}
	let { search, label, example, menu, address, children, more }: Props = $props();

	// What the person sees in the two fields. The address follows it, as in SearchBox.svelte.
	let text = $state(untrack(() => search.text));
	let only = $state(untrack(() => search.only));
	let waiting: ReturnType<typeof setTimeout> | undefined;
	afterNavigate(({ type }) => {
		if (type === 'goto') return;
		if (type === 'enter') {
			// It was typed before the page was ready.
			if (text !== search.text || only !== search.only) show();
			return;
		}
		clearTimeout(waiting);
		text = search.text;
		only = search.only;
	});
	function show() {
		clearTimeout(waiting);
		void goto(address(text.trim(), only), { replace: true, reset: false });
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
	<span class="field">
		<IconSearch size={20} aria-hidden="true" />
		<input
			type="search"
			name="q"
			bind:value={text}
			maxlength={LONGEST_SEARCH}
			placeholder={example}
			aria-label={label}
			autocomplete="off"
			oninput={showSoon}
		/>
	</span>
	<span class="only">
		<select name="only" bind:value={only} aria-label={menu} onchange={show}>
			{@render children()}
		</select>
		<IconDown size={18} aria-hidden="true" />
	</span>
	{@render more?.()}
</form>

<style>
	form {
		flex: var(--find-width, 0 1 460px);
		display: grid;
		grid-template-columns: var(--find-columns, minmax(0, 1fr) minmax(0, 1fr));
		gap: 12px;
	}

	.field,
	.only {
		position: relative;
		display: flex;
		align-items: center;
	}

	input,
	select {
		appearance: none;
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

	input:hover,
	select:hover {
		border-color: var(--border-hover);
	}

	input:focus {
		border-color: var(--violet);
	}

	input::placeholder {
		color: var(--text-3);
		opacity: 1;
	}

	.field > :global(svg) {
		position: absolute;
		left: 14px;
		color: var(--text-3);
		pointer-events: none;
	}

	select {
		padding-inline: 16px 40px;
		cursor: pointer;
	}

	.only > :global(svg) {
		position: absolute;
		right: 14px;
		color: var(--text-2);
		pointer-events: none;
	}

	form :global(:is(option, optgroup)) {
		background: var(--surface);
	}

	/* It shares the lines of a phone with what is beside it. */
	@media (max-width: 700px) {
		form {
			display: contents;
		}

		.field {
			grid-column: 1 / -1;
		}
	}
</style>
