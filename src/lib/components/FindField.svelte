<script lang="ts">
	import { untrack } from 'svelte';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import IconSearch from '@tabler/icons-svelte/icons/search';
	import type { ResolvedPathname } from '$app/types';
	import { LONGEST_SEARCH } from '#lib/board.ts';

	// Looks for what can be added to the thing of a page. The address follows what is typed, as in
	// SearchBox.svelte. There is one on a page, and its id is "find".
	interface Props {
		/** What was looked for, as the address has it. */
		find: string;
		/** What is typed now. */
		text?: string;
		/** The id of its title. */
		labelledby: string;
		hint: string;
		example: string;
		most?: number;
		address: (find: string) => ResolvedPathname;
	}
	let {
		find,
		text = $bindable(untrack(() => find)),
		labelledby,
		hint,
		example,
		most = LONGEST_SEARCH,
		address
	}: Props = $props();

	let waiting: ReturnType<typeof setTimeout> | undefined;
	// They went somewhere before the search came: it must not bring them back.
	beforeNavigate(() => {
		clearTimeout(waiting);
	});
	afterNavigate(({ type }) => {
		if (type === 'goto') return;
		if (type === 'enter') {
			// It was typed before the page was ready.
			if (text !== find) show();
			return;
		}
		clearTimeout(waiting);
		text = find;
	});
	function show() {
		clearTimeout(waiting);
		void goto(address(text.trim()), { replace: true, reset: false });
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
	<IconSearch size={20} aria-hidden="true" />
	<input
		bind:value={text}
		id="find"
		type="search"
		name="find"
		maxlength={most}
		placeholder={example}
		aria-labelledby={labelledby}
		aria-describedby="find-hint"
		autocomplete="off"
		oninput={showSoon}
	/>
</form>
<p id="find-hint">{hint}</p>

<style>
	form {
		position: relative;
		display: flex;
		align-items: center;
		margin-top: 8px;
	}

	form > :global(svg) {
		position: absolute;
		left: 14px;
		color: var(--text-3);
		pointer-events: none;
	}

	input {
		width: 100%;
		height: 48px;
		padding-inline: 44px 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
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

	p {
		margin-top: 8px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}
</style>
