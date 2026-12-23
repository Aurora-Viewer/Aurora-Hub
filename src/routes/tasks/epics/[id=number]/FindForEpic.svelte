<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate, goto } from '$app/navigation';
	import IconSearch from '@tabler/icons-svelte/icons/search';
	import { epicAddress } from '#lib/address.ts';
	import { LONGEST_SEARCH } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { EpicFound } from '#lib/tasks.ts';
	import EpicThing from './EpicThing.svelte';

	// What can be added to an epic: the open tasks, problems and ideas that say what was typed.
	interface Props {
		epic: number;
		/** What was looked for, as the address has it. */
		find: string;
		found: EpicFound[] | undefined;
		send: SubmitFunction;
	}
	let { epic, find, found, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.epics);

	// The address follows what is typed, as in SearchBox.svelte.
	let text = $state(untrack(() => find));
	let waiting: ReturnType<typeof setTimeout> | undefined;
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
		void goto(epicAddress(epic, { find: text.trim() }), { replace: true, reset: false });
	}
	function showSoon() {
		clearTimeout(waiting);
		waiting = setTimeout(show, 250);
	}
</script>

<section aria-labelledby="find-title">
	<h2 id="find-title">{t.find}</h2>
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
			maxlength={LONGEST_SEARCH}
			placeholder={t.findExample}
			aria-labelledby="find-title"
			aria-describedby="find-hint"
			autocomplete="off"
			oninput={showSoon}
		/>
	</form>
	<p id="find-hint" class="hint">{t.findHint}</p>
	<p class="read-out" role="status">{found && t.found(found.length)}</p>
	{#if found && found.length > 0}
		<ul>
			{#each found as item (`${item.of}-${String(item.id)}`)}
				<li>
					<EpicThing {item} narrow>
						<form method="POST" action="?/put" use:enhance={send}>
							<input type="hidden" name={item.of} value={item.id} />
							<input type="hidden" name="from" value={item.epic?.id ?? ''} />
							<button class="text-link" aria-label={t.putThis(item.title)}>{t.put}</button>
						</form>
					</EpicThing>
					{#if item.epic}<p class="elsewhere">{t.elsewhere(item.epic.title)}</p>{/if}
				</li>
			{/each}
		</ul>
	{:else if found}
		<p class="nothing">{t.notFound}</p>
	{/if}
</section>

<style>
	section {
		min-width: 0;
	}

	h2 {
		font-size: 17px;
		line-height: 30px;
	}

	[role='search'] {
		position: relative;
		display: flex;
		align-items: center;
		margin-top: 8px;
	}

	[role='search'] > :global(svg) {
		position: absolute;
		left: 14px;
		color: var(--text-3);
		pointer-events: none;
	}

	input:not([type='hidden']) {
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

	.hint,
	.nothing,
	.elsewhere {
		font-size: 14px;
		line-height: 20px;
	}

	.hint,
	.elsewhere {
		color: var(--text-3);
	}

	.hint {
		margin-top: 8px;
	}

	.nothing {
		margin-top: 16px;
		color: var(--text-2);
		font-size: 15px;
	}

	ul {
		margin-top: 8px;
	}

	li {
		padding-block: 4px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.elsewhere {
		margin: 0 0 6px 32px;
		overflow-wrap: anywhere;
	}

	button {
		margin-right: -4px;
	}
</style>
