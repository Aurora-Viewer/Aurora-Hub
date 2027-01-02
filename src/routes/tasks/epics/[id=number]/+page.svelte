<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconEdit from '@tabler/icons-svelte/icons/pencil';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import IconOut from '@tabler/icons-svelte/icons/x';
	import { epicAddress, epicsAddress, readTaskAsk } from '#lib/address.ts';
	import WorkThing from '#lib/components/WorkThing.svelte';
	import type { Subject } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { notOnGitHub } from '#lib/i18n/not-on-github.ts';
	import type { EpicAnswer } from '#lib/tasks.ts';
	import type { PageProps } from './$types';
	import EpicSide from './EpicSide.svelte';
	import EpicText from './EpicText.svelte';
	import FindForEpic from './FindForEpic.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.epics);
	const epic = $derived(data.epic);
	const ask = $derived(readTaskAsk(page.url.searchParams));
	const editing = $derived(data.changes && ask === 'edit');
	const parts = $derived(
		[
			{ title: t.left, items: epic.items.filter(({ over }) => !over) },
			{ title: t.over, items: epic.items.filter(({ over }) => over) }
		].filter(({ items }) => items.length > 0)
	);

	// What the last button did, or why it did not. Without JavaScript, it comes with the page.
	type Came = EpicAnswer | { why: string; by?: Subject | undefined };
	let latest = $state<{ on: number; came: Came | undefined }>();
	const came = $derived.by((): Came | undefined => {
		if (latest?.on === epic.id) return latest.came;
		if (form?.done) return form;
		return form?.why ? { why: form.why, by: form.by } : undefined;
	});
	const say = (what: Came | undefined) => (latest = { on: epic.id, came: what });
	/** Something that is in the epic now, or not any more. */
	const moved = $derived<Extract<EpicAnswer, { item: object }> | undefined>(
		came && 'item' in came ? came : undefined
	);
	const done = $derived<Exclude<EpicAnswer, { item: object }>['done'] | undefined>(
		came && 'done' in came && !('item' in came) ? came.done : undefined
	);
	/** They can still take its issue back. */
	const undoable = $derived(data.github?.issue?.undoable && (!came || done === 'issued'));
	const said = $derived.by(() => {
		if (done === 'issued' || undoable) {
			// When GitHub does not answer, it is said beside it.
			return data.github?.issue?.number ? i18n.t.onGitHub.did.issued : undefined;
		}
		return done && (done === 'unlinked' ? i18n.t.onGitHub.did[done] : t.did[done]);
	});
	const wrong = $derived.by(() => {
		if (!came || !('why' in came)) return undefined;
		const { why, by } = came;
		if (why === 'changed') return i18n.t.work.changed;
		if (why === 'late') return i18n.t.teamHalf.late;
		const labels = data.freeze?.labels;
		return notOnGitHub(i18n.t, why, { by, labels }) ?? i18n.t.teamHalf.failed;
	});

	let whole = $state<HTMLElement>();
	async function focusOn(...whats: string[]) {
		await tick();
		const found = whats.map((what) => whole?.querySelector<HTMLElement>(what));
		found.find((one) => one)?.focus();
	}

	const send: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			if (result.type !== 'success') {
				const failed = { why: 'failed' };
				say(result.type === 'failure' ? { ...failed, ...result.data } : failed);
				// What the page showed is old.
				return refreshAll();
			}
			const answer = result.data as unknown as EpicAnswer;
			// The question is over.
			if (ask) await goto(epicAddress(epic.id), { replace: true, reset: false, refreshAll: true });
			else await refreshAll();
			say(answer);
			if (answer.done === 'put') await focusOn('#find');
			else if (answer.done === 'out' || answer.done === 'issued') await focusOn('.undo');
			else if (answer.done !== 'saved') await focusOn('.actions :is(button, a)', '.back');
		};

	async function leave(back: string) {
		say(undefined);
		await goto(epicAddress(epic.id), { replace: true, reset: false });
		await focusOn(back);
	}
	async function closeText(saved: boolean) {
		await goto(epicAddress(epic.id), { replace: true, reset: false, refreshAll: saved });
		say(saved ? { done: 'saved' } : undefined);
		await focusOn('.edit');
	}
</script>

<svelte:head>
	<title>{epic.title} · {i18n.t.siteName}</title>
</svelte:head>

<div bind:this={whole}>
	<a class="text-link back" href={epicsAddress(epic.closedAt !== null)}>
		<IconBack size={20} aria-hidden="true" />{epic.closedAt ? t.closedTitle : i18n.t.tasks.epics}
	</a>

	<article class="card" class:highlight={epic.highlight}>
		<div class="text">
			{#if editing}
				<h1 class="read-out">{epic.title}</h1>
				<EpicText
					{epic}
					owners={data.owners}
					refused={form?.edit ? form : undefined}
					onclose={closeText}
				/>
			{:else}
				<div class="head">
					<h1>{epic.title}</h1>
					{#if data.changes}
						<a
							class="edit"
							href={epicAddress(epic.id, { ask: 'edit' })}
							aria-label={t.edit}
							title={t.edit}
							data-sveltekit-reset="false"
							data-sveltekit-replacestate
						>
							<IconEdit size={20} aria-hidden="true" />
						</a>
					{/if}
				</div>
				{#if epic.highlight}
					<p class="important">
						<IconHighlight size={20} aria-hidden="true" />
						<span><strong>{i18n.t.work.highlight.tag}</strong> {epic.highlight.why}</span>
					</p>
				{/if}
				<p class="goal" class:none={!epic.goal}>{epic.goal || t.noGoal}</p>
			{/if}
			<div class="result" role="status">
				{#if said && !ask}
					<p><IconDone size={20} aria-hidden="true" />{said}</p>
				{/if}
				{#if undoable && !ask}
					<form method="POST" action="?/unlink" use:enhance={send}>
						<button class="text-link undo">{i18n.t.teamHalf.undo}</button>
					</form>
				{/if}
			</div>
			{#if wrong && !ask}
				<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
			{/if}
		</div>
		{#if data.person}
			{#key epic.id}
				<EpicSide
					{epic}
					who={data.person}
					labels={data.labels}
					github={data.github}
					freeze={data.freeze}
					changes={data.changes}
					now={data.now}
					{ask}
					{wrong}
					{send}
					onleave={leave}
				/>
			{/key}
		{/if}
	</article>

	<div class="under" class:alone={!data.changes}>
		<div>
			<div class="result" role="status">
				{#if moved && !ask}
					<p><IconDone size={20} aria-hidden="true" />{t.did[moved.done](moved.item.title)}</p>
					{#if moved.done === 'out' && data.changes}
						<form method="POST" action="?/put" use:enhance={send}>
							<input type="hidden" name={moved.item.of} value={moved.item.id} />
							<button class="text-link undo">{i18n.t.teamHalf.undo}</button>
						</form>
					{/if}
				{/if}
			</div>
			{#each parts as { title, items } (title)}
				<section>
					<h2>{title} <span>{i18n.t.count(items.length)}</span></h2>
					<ul>
						{#each items as item (`${item.of}-${String(item.id)}`)}
							<li>
								<WorkThing {item}>
									{#if data.changes}
										<form method="POST" action="?/takeOut" use:enhance={send}>
											<input type="hidden" name={item.of} value={item.id} />
											<button
												class="out"
												aria-label={t.takeOut(item.title)}
												title={t.takeOut(item.title)}
											>
												<IconOut size={18} aria-hidden="true" />
											</button>
										</form>
									{/if}
								</WorkThing>
							</li>
						{/each}
					</ul>
				</section>
			{:else}
				{#if !epic.closedAt}
					<h2>{t.empty}</h2>
					<p class="hint">{data.changes ? t.emptyHint : t.emptyRead}</p>
				{/if}
			{/each}
		</div>
		{#if data.changes}
			{#key epic.id}
				<FindForEpic epic={epic.id} find={data.find} found={data.found} {send} />
			{/key}
		{/if}
	</div>
</div>

<style>
	.back {
		margin-left: -2px;
	}

	/* A decision card, like the one of a task: what it is on the left, where it stands on the right. */
	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 320px;
		gap: 40px;
		margin-top: 16px;
		padding: 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.highlight {
		box-shadow: inset 0 0 0 2px var(--highlight);
	}

	.text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 16px;
	}

	h1 {
		min-width: 0;
		font-size: 28px;
		line-height: 36px;
		overflow-wrap: anywhere;
	}

	.edit {
		flex: none;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		margin: -4px -8px -4px 0;
		border-radius: var(--radius);
		color: var(--text-2);
	}

	.edit:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.goal {
		max-width: 60ch;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	.none {
		color: var(--text-3);
	}

	.important {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		overflow-wrap: anywhere;
	}

	.important > :global(svg) {
		margin-top: 3px;
	}

	.important > :global(svg),
	.important strong {
		color: var(--highlight);
	}

	/* The same two columns as the card. */
	.under {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 320px;
		gap: 40px;
		margin-top: 48px;
		padding-inline: 32px;
	}

	.under > div {
		min-width: 0;
	}

	.alone {
		grid-template-columns: minmax(0, 1fr);
	}

	.result:has(p) {
		margin-bottom: 8px;
	}

	section + section {
		margin-top: 32px;
	}

	h2 {
		font-size: 17px;
		line-height: 30px;
	}

	h2 span {
		margin-left: 4px;
		color: var(--text-3);
		font-size: 15px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.out {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		margin-right: -13px;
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

	.hint {
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
	}

	@media (max-width: 1000px) {
		.card,
		.under {
			grid-template-columns: minmax(0, 1fr);
		}

		.card {
			gap: 28px;
		}
	}

	@media (max-width: 700px) {
		.card {
			margin-inline: -8px;
			padding: 24px 16px;
		}

		.under {
			padding-inline: 0;
		}
	}
</style>
