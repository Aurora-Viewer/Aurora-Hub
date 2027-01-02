<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconOut from '@tabler/icons-svelte/icons/x';
	import { readTaskNumber, taskAddress } from '#lib/address.ts';
	import { LONGEST_TITLE } from '#lib/board.ts';
	import FindField from '#lib/components/FindField.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import WorkThing from '#lib/components/WorkThing.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { isTaskOver, STARTS, taskItem, type NotRelated, type TaskRow } from '#lib/tasks.ts';

	// The tasks this one goes with, and one field for one more: it finds a task, or writes a new one.
	interface Props {
		task: number;
		related: TaskRow[];
		/** What was looked for, as the address has it. */
		find: string;
		found: TaskRow[] | undefined;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: NotRelated | 'title' | undefined;
	}
	let { task, related, find, found, refused }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

	const left = $derived(related.filter(({ column }) => !isTaskOver(column)));
	const over = $derived(related.filter(({ column }) => isTaskOver(column)));

	let text = $state(untrack(() => find));
	/** What is typed can be the title of a new one, unless it says which one it is. */
	const title = $derived(readTaskNumber(text) ? '' : text.trim());

	const address = (find: string) => taskAddress(task, undefined, find);

	let wrong = $derived(refused && reason(refused));
	function reason(why: string) {
		if (why === 'many') return t.related.many;
		if (why === 'title') return t.wrong.title;
		return why === 'gone' ? i18n.t.work.changed : i18n.t.teamHalf.failed;
	}

	let whole = $state<HTMLElement>();
	let busy = false;
	/** `then` is where the focus goes: what was pressed may not be there any more. */
	const send =
		(then: () => HTMLElement | null | undefined, renew: () => Promise<void>): SubmitFunction =>
		({ cancel }) => {
			if (busy) {
				cancel();
				return;
			}
			busy = true;
			return async ({ result, update }) => {
				busy = false;
				if (result.type === 'redirect') return update();
				if (result.type !== 'success') {
					// What the page showed may be old.
					await refreshAll();
					wrong = reason(result.type === 'failure' ? String(result.data?.['related']) : '');
					return;
				}
				await renew();
				wrong = undefined;
				await tick();
				then()?.focus();
			};
		};
	const field = () => whole?.querySelector<HTMLElement>('#find');

	const relate = send(field, refreshAll);
	const add = send(field, () => {
		text = '';
		return goto(taskAddress(task), { replace: true, reset: false, refreshAll: true });
	});
	/** The next cross comes in its place. */
	const unrelate = (place: number) =>
		send(() => {
			const crosses = [...(whole?.querySelectorAll<HTMLElement>('.out') ?? [])];
			// Not those that are folded.
			const seen = crosses.filter((one) => one.offsetParent);
			return seen[Math.min(place, seen.length - 1)] ?? field();
		}, refreshAll);
</script>

{#snippet rows(tasks: TaskRow[], from: number)}
	{#each tasks as one, place (one.id)}
		<li>
			<WorkThing item={taskItem(one)}>
				<form method="POST" action="?/relate" use:enhance={unrelate(from + place)}>
					<input type="hidden" name="task" value={one.id} />
					<input type="hidden" name="wanted" value="no" />
					<button
						class="out"
						aria-label={t.related.remove(one.title)}
						title={t.related.remove(one.title)}
					>
						<IconOut size={18} aria-hidden="true" />
					</button>
				</form>
			</WorkThing>
		</li>
	{/each}
{/snippet}

<section bind:this={whole} aria-labelledby="related-title">
	<div class="head">
		<h2 id="related-title">{t.related.title}</h2>
		<p role="status">{related.length > 0 ? t.related.left(left.length, related.length) : ''}</p>
	</div>
	{#if left.length > 0}
		<ul>{@render rows(left, 0)}</ul>
	{/if}
	{#if over.length > 0}
		<Fold>
			{#snippet title()}{t.related.over(over.length)}{/snippet}
			<ul>{@render rows(over, left.length)}</ul>
		</Fold>
	{/if}

	<p id="relate-title">{t.related.find}</p>
	<FindField
		{find}
		bind:text
		labelledby="relate-title"
		hint={t.related.findHint}
		example={i18n.t.epics.findExample}
		most={LONGEST_TITLE}
		{address}
	/>
	<p class="read-out" role="status">{found && i18n.t.archive.found(found.length)}</p>
	{#if found && found.length > 0}
		<ul class="found">
			{#each found as one (one.id)}
				<li>
					<WorkThing item={taskItem(one)} narrow>
						<form method="POST" action="?/relate" use:enhance={relate}>
							<input type="hidden" name="task" value={one.id} />
							<input type="hidden" name="wanted" value="yes" />
							<button class="text-link" aria-label={t.related.relateThis(one.title)}>
								{t.related.relate}
							</button>
						</form>
					</WorkThing>
				</li>
			{/each}
		</ul>
	{:else if found && !title}
		<p class="nothing">{t.none}</p>
	{/if}
	{#if title}
		<form class="new" method="POST" action="?/addRelated" use:enhance={add}>
			<input type="hidden" name="title" value={title} />
			{#each STARTS as column (column)}
				<button class="button quiet" name="column" value={column}>
					{t.related.add(t.columns[column])}
				</button>
			{/each}
		</form>
	{/if}
	{#if wrong}
		<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</section>

<style>
	section {
		padding-top: 16px;
		border-top: 1px solid var(--divider);
	}

	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 16px;
	}

	h2 {
		font-size: 17px;
		line-height: 30px;
	}

	.head p {
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	#relate-title {
		margin-top: 12px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.found {
		margin-top: 8px;
	}

	.nothing {
		margin-top: 16px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 20px;
	}

	.new {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}

	.out {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		margin-left: 12px;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	.out:hover {
		background: var(--surface-2);
		color: var(--text);
	}
</style>
