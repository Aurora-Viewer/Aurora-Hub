<script lang="ts">
	import { untrack } from 'svelte';
	import type { SubmitFunction } from '$app/forms';
	import { afterNavigate, goto } from '$app/navigation';
	import IconDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconBoard from '@tabler/icons-svelte/icons/layout-kanban';
	import IconList from '@tabler/icons-svelte/icons/list';
	import IconSearch from '@tabler/icons-svelte/icons/search';
	import { tasksAddress } from '#lib/address.ts';
	import { LONGEST_SEARCH } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { COLUMNS, readColumn, type EpicName, type TaskSearch } from '#lib/tasks.ts';
	import AddLine from './AddLine.svelte';

	// One line over the tasks: what adds one, what finds some, and how they are shown.
	interface Props {
		search: TaskSearch;
		menu: {
			others: { id: string; username: string }[];
			labels: { id: number; name: string }[];
			epics: EpicName[];
		};
		/** Adds a task. */
		send: SubmitFunction;
	}
	let { search, menu, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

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
		// One column is a list. Without it, the page is as it was before.
		const view = readColumn(only) || !readColumn(search.only) ? search.view : 'board';
		void goto(tasksAddress({ text: text.trim(), only, view }), { replace: true, reset: false });
	}
	function showSoon() {
		clearTimeout(waiting);
		waiting = setTimeout(show, 250);
	}

	const views = $derived([
		{
			view: 'board' as const,
			name: t.board,
			icon: IconBoard,
			only: readColumn(search.only) ? '' : search.only
		},
		{ view: 'list' as const, name: t.list, icon: IconList, only: search.only }
	]);
</script>

<div class="controls">
	<div class="add">
		<AddLine id="new-task" label={t.add} example={t.example} button={t.send} {send} />
	</div>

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
				placeholder={t.searchExample}
				aria-label={t.search}
				autocomplete="off"
				oninput={showSoon}
			/>
		</span>
		<span class="only">
			<select name="only" bind:value={only} aria-label={t.only} onchange={show}>
				<option value="">{t.all}</option>
				<optgroup label={t.who}>
					<option value="me">{t.mine}</option>
					<option value="nobody">{t.nobody}</option>
					{#each menu.others as { id, username } (id)}
						<option value="who-{id}">{username}</option>
					{/each}
				</optgroup>
				<optgroup label={t.column}>
					{#each COLUMNS as column (column)}
						<option value={column}>{t.columns[column]}</option>
					{/each}
				</optgroup>
				{#if menu.epics.length > 0}
					<optgroup label={t.epic}>
						{#each menu.epics as { id, title } (id)}
							<option value="epic-{id}">{title}</option>
						{/each}
					</optgroup>
				{/if}
				<optgroup label={i18n.t.labels.title}>
					{#each menu.labels as { id, name } (id)}
						<option value="label-{id}">{name}</option>
					{/each}
				</optgroup>
			</select>
			<IconDown size={18} aria-hidden="true" />
		</span>
		{#if search.view === 'list'}<input type="hidden" name="view" value="list" />{/if}
	</form>

	<div class="views" role="group" aria-label={t.view}>
		{#each views as { view, name, icon: Icon, only } (view)}
			<a
				href={tasksAddress({ text: search.text, only, view })}
				aria-label={name}
				title={name}
				aria-current={search.view === view ? 'true' : undefined}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				<Icon size={20} aria-hidden="true" />
			</a>
		{/each}
	</div>
</div>

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.add {
		flex: 1 1 340px;
	}

	.field,
	.only {
		position: relative;
		display: flex;
		align-items: center;
	}

	[role='search'] {
		flex: 0 1 460px;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 12px;
	}

	input:not([type='hidden']),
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

	option,
	optgroup {
		background: var(--surface);
	}

	.views {
		display: flex;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
	}

	.views a {
		width: 46px;
		height: 46px;
		display: grid;
		place-items: center;
		border-radius: calc(var(--radius) - 1px);
		color: var(--text-3);
	}

	.views a:hover {
		color: var(--text);
	}

	.views a[aria-current] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	/* The two forms share the lines of a phone. */
	@media (max-width: 700px) {
		.controls {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.add,
		.field {
			grid-column: 1 / -1;
		}

		[role='search'] {
			display: contents;
		}
	}
</style>
