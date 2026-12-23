<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconNothing from '@tabler/icons-svelte/icons/checkbox';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate, goto, refreshAll } from '$app/navigation';
	import { taskAddress, tasksAddress } from '#lib/address.ts';
	import { ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { BoardAnswer, Column, TaskRow } from '#lib/tasks.ts';
	import type { PageProps } from './$types';
	import TaskCard from './TaskCard.svelte';
	import TaskControls from './TaskControls.svelte';
	import TeamTabs from './TeamTabs.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);
	const search = $derived(data.search);
	const isBoard = $derived(search.view === 'board');
	const total = $derived(data.groups.reduce((sum, group) => sum + group.total, 0));

	// What the last button did, said until another page is asked for.
	let latest = $state<BoardAnswer>();
	afterNavigate(({ type }) => {
		if (type !== 'enter') latest = undefined;
	});
	const answer = $derived<BoardAnswer | undefined>(latest ?? form ?? undefined);
	const said = $derived.by(() => {
		if (!answer) return data.removed && t.did.removed(data.removed.title);
		if ('why' in answer) return undefined;
		const { title, column } = answer.task;
		if (answer.done === 'added') return t.did.added(title);
		if (answer.done === 'back') return t.did.back(title);
		return t.did.moved(title, t.columns[column]);
	});
	const why = $derived.by(() => {
		if (!answer || !('why' in answer)) return undefined;
		if (answer.why === 'empty') return t.empty;
		return answer.why === 'changed' ? i18n.t.work.changed : i18n.t.teamHalf[answer.why];
	});

	const send: SubmitFunction =
		({ submitter }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const came =
				result.type === 'error' ? { why: 'failed' as const } : (result.data as BoardAnswer);
			// Once it is back, the address does not say any more that it is gone.
			if (data.removed && 'done' in came)
				await goto(tasksAddress(search), { replace: true, reset: false, refreshAll: true });
			else await refreshAll();
			latest = came;
			// Its menu went with it to another column.
			if (submitter && 'done' in came && came.done !== 'added') {
				await tick();
				const menu = document.querySelector<HTMLElement>(`#task-${String(came.task.id)} summary`);
				(menu ?? document.querySelector<HTMLElement>('.undo'))?.focus();
			}
		};

	// On a computer, a card can also be dragged to another column. The menu does the same.
	let dragged = $state<TaskRow>();
	let over = $state<Column>();
	let to = $state<Column>();
	let dropping = $state<HTMLFormElement>();
	async function drop(column: Column) {
		over = undefined;
		if (!dragged || dragged.column === column) return;
		to = column;
		await tick();
		dropping?.requestSubmit();
	}
</script>

<svelte:head>
	<title>{t.tasks} · {i18n.t.siteName}</title>
</svelte:head>

<TeamTabs here="tasks" />
<TaskControls {search} menu={data.menu} {send} />

{#if total === 0 && (search.text || search.only)}
	<div class="none">
		<EmptyList icon={IconNothing} title={t.none} text={t.noneHint}>
			<a class="button quiet" href={tasksAddress({ view: isBoard ? 'board' : 'list' })}>
				{t.showAll}
			</a>
		</EmptyList>
	</div>
{:else if isBoard}
	<div class="board">
		{#each data.groups as { column, rows, total } (column)}
			<section
				class:over={over === column && dragged?.column !== column}
				class:backlog={column === 'backlog'}
				aria-labelledby="column-{column}"
				ondragover={(event) => {
					if (!dragged) return;
					event.preventDefault();
					over = column;
				}}
				ondragleave={({ currentTarget, relatedTarget }) => {
					if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget)))
						over = undefined;
				}}
				ondrop={(event) => {
					event.preventDefault();
					void drop(column);
				}}
			>
				<h2 id="column-{column}">
					{t.columns[column]} <span>{i18n.t.count(total)}</span>
				</h2>
				{#if rows.length > 0}
					<ul>
						{#each rows as task (task.id)}
							<li
								draggable="true"
								class:dragged={dragged === task}
								ondragstart={() => (dragged = task)}
								ondragend={() => {
									dragged = undefined;
									over = undefined;
								}}
							>
								<TaskCard {task} me={data.me} {send} />
							</li>
						{/each}
					</ul>
				{:else}
					<p class="nothing">{t.nothing}</p>
				{/if}
				{#if total > rows.length || (column === 'backlog' && total > 3)}
					<a
						class="text-link"
						class:on-phone={total === rows.length}
						href={tasksAddress({ text: search.text, only: column })}
						aria-describedby="column-{column}"
					>
						{column === 'done' ? t.older : t.seeAll}
					</a>
				{/if}
			</section>
		{/each}
	</div>
	<form bind:this={dropping} method="POST" action="?/move" hidden use:enhance={send}>
		<input name="task" value={dragged?.id} />
		<input name="from" value={dragged?.column} />
		<input name="to" value={to} />
	</form>
{:else}
	{#each data.groups as { column, rows, total } (column)}
		<section class="group" aria-labelledby="column-{column}">
			<h2 id="column-{column}">{t.columns[column]} <span>{i18n.t.count(total)}</span></h2>
			<ul>
				{#each rows as task (task.id)}
					<li><TaskCard {task} wide me={data.me} {send} /></li>
				{/each}
			</ul>
		</section>
	{/each}
	{#if data.more}
		<a
			class="button quiet more"
			href={tasksAddress({ ...search, rows: search.rows + ROWS_PER_PAGE })}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{i18n.t.board.showMore}
		</a>
	{/if}
{/if}

<!-- It stays in view: the task may be far down the page. -->
<div class="did" class:empty={!said && !why}>
	<div class="result" role="status">
		{#if said}
			<p><IconDone size={20} aria-hidden="true" />{said}</p>
			{#if answer && 'done' in answer && answer.done === 'added'}
				<a class="text-link" href={taskAddress(answer.task.id)}>{t.open}</a>
			{:else if answer && 'done' in answer && answer.done === 'moved' && answer.task.step}
				<form method="POST" action="?/undo" use:enhance={send}>
					<input type="hidden" name="task" value={answer.task.id} />
					<input type="hidden" name="step" value={answer.task.step} />
					<button class="text-link undo">{i18n.t.teamHalf.undo}</button>
				</form>
			{:else if !answer && data.removed}
				<form method="POST" action="?/putBack" use:enhance={send}>
					<input type="hidden" name="task" value={data.removed.id} />
					<button class="text-link undo">{i18n.t.teamHalf.undo}</button>
				</form>
			{/if}
		{/if}
	</div>
	{#if why}
		<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{why}</p>
	{/if}
</div>

<style>
	h2 {
		font-size: 17px;
		line-height: 24px;
	}

	h2 span {
		margin-left: 4px;
		color: var(--text-3);
		font-size: 15px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	.none {
		margin-top: 24px;
	}

	.board {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 16px;
		margin: 24px -8px 0;
	}

	.board section {
		padding: 8px;
		border-radius: var(--radius-card);
	}

	/* What is dragged would land here. */
	.board .over {
		background: var(--violet-soft);
	}

	.board ul {
		display: grid;
		gap: 8px;
		margin-top: 12px;
	}

	.dragged {
		opacity: 0.5;
	}

	.nothing {
		margin-top: 12px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.board .text-link {
		margin-top: 4px;
		font-size: 15px;
	}

	.on-phone {
		display: none;
	}

	.group {
		margin-top: 32px;
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	.group ul {
		margin: 8px -16px 0;
	}

	.group li {
		position: relative;
	}

	.group li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--divider);
	}

	.more {
		margin-top: 24px;
	}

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

	@media (max-width: 1100px) {
		.board {
			grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		}
	}

	@media (max-width: 700px) {
		.board {
			gap: 24px;
		}

		/* The rest of the page is under it: a phone shows the first ones. */
		.backlog li:nth-child(n + 4) {
			display: none;
		}

		.on-phone {
			display: inline-flex;
		}
	}
</style>
