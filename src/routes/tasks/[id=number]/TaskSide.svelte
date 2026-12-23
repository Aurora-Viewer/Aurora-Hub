<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import IconLink from '@tabler/icons-svelte/icons/link';
	import IconRemove from '@tabler/icons-svelte/icons/trash';
	import IconUnlink from '@tabler/icons-svelte/icons/x';
	import { epicAddress, postAddress, taskAddress, type TaskAsk } from '#lib/address.ts';
	import ChoiceMenu from '#lib/components/ChoiceMenu.svelte';
	import EpicMenu from '#lib/components/EpicMenu.svelte';
	import HolderMenu from '#lib/components/HolderMenu.svelte';
	import Labels from '#lib/components/Labels.svelte';
	import { KIND_ICONS } from '#lib/components/looks.ts';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import TakeButton from '#lib/components/TakeButton.svelte';
	import TeamBox from '#lib/components/TeamBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Label } from '#lib/labels.ts';
	import type { Reader } from '#lib/moderation.ts';
	import { can } from '#lib/roles.ts';
	import {
		COLUMNS,
		isTaskOver,
		mayPrioritise,
		PRIORITIES,
		type EpicName,
		type TaskDid,
		type TaskPage
	} from '#lib/tasks.ts';

	// Where a task is, who does it and how much it matters: each word is the menu that changes it, for
	// who may. The server asks for the rights again: +page.server.ts.
	interface Props {
		task: TaskPage;
		who: Reader;
		labels: Label[];
		epics: EpicName[];
		ask: TaskAsk | undefined;
		done: TaskDid | undefined;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: string | undefined;
		ondone: (done: TaskDid | undefined) => void;
	}
	let { task, who, labels, epics, ask, done, refused, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

	const over = $derived(isTaskOver(task.column));
	const gives = $derived(can(who, 'assign') && !over);
	const said = $derived.by(() => {
		if (done === 'saved' || done === 'undone') return t.did[done];
		if (!task.done) return undefined;
		if ('step' in task.done) return t.did.movedHere(t.columns[task.done.column]);
		const { what, username } = task.done.work;
		return i18n.t.work.did[what](username ?? '');
	});

	let text = $state('');
	let whole = $state<HTMLElement>();
	const reasons = $derived<Record<string, string>>({
		changed: i18n.t.work.changed,
		late: i18n.t.teamHalf.late,
		number: t.link.wrong
	});
	const reason = (why: string) => reasons[why] ?? i18n.t.teamHalf.failed;
	let wrong = $derived(refused && reason(refused));

	/** What took the place of the button that was pressed. */
	async function focusOn(...whats: string[]) {
		await tick();
		const found = whats.map((what) => whole?.querySelector<HTMLElement>(what));
		found.find((one) => one)?.focus();
	}
	const leave = () => goto(taskAddress(task.id), { replace: true, reset: false, refreshAll: true });

	const send =
		(renew: () => Promise<void>): SubmitFunction =>
		({ submitter }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			if (result.type !== 'success') {
				const why = result.type === 'failure' ? String(result.data?.['team']) : '';
				// What the page showed is old.
				if (why === 'changed' || why === 'late') await refreshAll();
				wrong = reason(why);
				return;
			}
			await renew();
			wrong = undefined;
			ondone((result.data as { done: TaskDid }).done);
			// A menu saves by itself, and it is still there.
			if (submitter) await focusOn('.undo', '.actions :is(button, a)');
		};
	const act = send(refreshAll);

	async function close(back: string) {
		wrong = undefined;
		await goto(taskAddress(task.id), { replace: true, reset: false });
		await focusOn(back);
	}
</script>

{#snippet opener(what: TaskAsk, Icon: typeof IconLink, words: string)}
	<a
		class="text-link {what}"
		href={taskAddress(task.id, what)}
		data-sveltekit-reset="false"
		data-sveltekit-replacestate
		onclick={() => (text = '')}
	>
		<Icon size={20} aria-hidden="true" />{words}
	</a>
{/snippet}

<div bind:this={whole} class="side">
	<h2 class="read-out">{t.about}</h2>
	{#if !gives && !over && !task.holder && task.mayTake}
		<TakeButton about={{ task: task.id }} mine={false} main action="?/assign" send={act} />
	{/if}

	<div class="facts">
		<span id="task-column">{t.column}</span>
		<ChoiceMenu
			id="column"
			name="to"
			value={task.column}
			choices={COLUMNS.map((column) => ({ value: column, label: t.columns[column] }))}
			labelledby="task-column"
			save={t.save}
			action="?/move"
			send={act}
		>
			<input type="hidden" name="from" value={task.column} />
		</ChoiceMenu>

		<span>{t.who}</span>
		{#if gives && task.workers}
			<HolderMenu
				about={{ task: task.id }}
				holder={task.holder?.id}
				workers={task.workers}
				label={t.holder}
				action="?/assign"
				send={act}
			/>
		{:else}
			<p class:none={!task.holder}>{task.holder?.username ?? i18n.t.work.nobody}</p>
		{/if}

		<span id="task-priority">{t.priority}</span>
		{#if mayPrioritise(who)}
			<ChoiceMenu
				id="priority"
				name="to"
				value={task.priority ?? ''}
				choices={[
					{ value: '', label: t.noPriority },
					...PRIORITIES.map((one) => ({ value: one, label: t.priorities[one] }))
				]}
				labelledby="task-priority"
				save={t.save}
				action="?/priority"
				send={act}
			>
				<input type="hidden" name="from" value={task.priority ?? ''} />
			</ChoiceMenu>
		{:else}
			<p class:none={!task.priority}>
				{task.priority ? t.priorities[task.priority] : t.noPriority}
			</p>
		{/if}

		{#if can(who, 'epics') && (epics.length > 0 || task.epic)}
			{#if task.epic}
				<a id="task-epic" href={epicAddress(task.epic.id)}>{t.epic}</a>
			{:else}
				<span id="task-epic">{t.epic}</span>
			{/if}
			<EpicMenu epic={task.epic} {epics} labelledby="task-epic" send={act} />
		{:else if task.epic}
			<span>{t.epic}</span>
			<p><a href={epicAddress(task.epic.id)}>{task.epic.title}</a></p>
		{/if}
	</div>

	<div class="did">
		<div class="result" role="status">
			{#if said && !wrong && !ask}
				<p><IconDone size={20} aria-hidden="true" />{said}</p>
			{/if}
		</div>
		{#if task.done && done !== 'saved' && done !== 'undone' && !wrong && !ask}
			<form
				method="POST"
				action="?/{'step' in task.done ? 'undoMove' : 'undoWork'}"
				use:enhance={act}
			>
				{#if 'step' in task.done}
					<input type="hidden" name="step" value={task.done.step} />
				{:else}
					<input type="hidden" name="work" value={task.done.work.id} />
				{/if}
				<button class="text-link undo">{i18n.t.teamHalf.undo}</button>
			</form>
		{/if}
		{#if wrong && !ask}
			<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
		{/if}
	</div>

	<Labels labels={{ all: labels, has: task.has, frozen: false }} {who} mayChoose mayEdit={false} />

	{#if task.post}
		{@const { post } = task}
		{@const Icon = KIND_ICONS[post.kind]}
		<div class="post">
			<Icon size={20} aria-hidden="true" />
			<p>
				<a href={postAddress(post)}>{post.title}</a>
				<span><StatusLabel {post} /></span>
			</p>
			<form method="POST" action="?/link" use:enhance={act}>
				<input type="hidden" name="from" value={post.id} />
				<button class="unlink" aria-label={t.link.remove} title={t.link.remove}>
					<IconUnlink size={18} aria-hidden="true" />
				</button>
			</form>
		</div>
	{/if}
	<!-- The issue of a task on GitHub goes here, once tasks have one (docs/SPEC.md, 7.4). -->

	{#if ask === 'link'}
		<TeamBox
			action="?/link"
			label={t.link.label}
			hint={t.link.hint}
			example={t.link.example}
			send={t.link.send}
			short
			bind:text
			{wrong}
			onsend={send(leave)}
			cancel={taskAddress(task.id)}
			oncancel={() => void close('.link')}
		/>
	{:else if ask === 'highlight'}
		<TeamBox
			action="?/highlight"
			label={i18n.t.work.highlight.label}
			hint={i18n.t.work.highlight.hint}
			example={i18n.t.work.highlight.example}
			send={i18n.t.work.highlight.open}
			bind:text
			{wrong}
			onsend={send(leave)}
			cancel={taskAddress(task.id)}
			oncancel={() => void close('.highlight')}
		>
			<input type="hidden" name="wanted" value="yes" />
		</TeamBox>
	{:else}
		<div class="actions">
			{#if task.mine && !gives && !over}
				<TakeButton about={{ task: task.id }} mine action="?/assign" send={act} />
			{/if}
			{#if gives && task.highlight}
				<form method="POST" action="?/highlight" use:enhance={act}>
					<button class="text-link">
						<IconHighlight size={20} aria-hidden="true" />{i18n.t.work.highlight.remove}
					</button>
				</form>
			{:else if gives}
				{@render opener('highlight', IconHighlight, i18n.t.work.highlight.open)}
			{/if}
			{#if !task.post}{@render opener('link', IconLink, t.link.open)}{/if}
			<form method="POST" action="?/remove" use:enhance>
				<button class="text-link">
					<IconRemove size={20} aria-hidden="true" />{t.remove}
				</button>
			</form>
		</div>
	{/if}
</div>

<style>
	.side {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.facts {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 8px 16px;
	}

	.facts > :is(span, a) {
		font-size: 15px;
		line-height: 22px;
	}

	.facts > span {
		color: var(--text-2);
	}

	/* As high as the menus beside it. */
	.facts > p {
		display: flex;
		align-items: center;
		min-height: 48px;
		font-size: 16px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.facts > .none {
		color: var(--text-3);
	}

	.did:not(:has(p)) {
		display: none;
	}

	.did form {
		margin-left: 24px;
	}

	.post {
		display: grid;
		grid-template-columns: 20px minmax(0, 1fr) 32px;
		gap: 10px;
		padding-top: 16px;
		border-top: 1px solid var(--divider);
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.post a {
		color: var(--text);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.post span {
		display: block;
	}

	.unlink {
		width: 32px;
		height: 32px;
		display: grid;
		place-items: center;
		margin-top: -5px;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	.unlink:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.actions {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding-top: 8px;
		border-top: 1px solid var(--divider);
	}

	/* Their icons start where the rest does. */
	.actions :global(.text-link) {
		margin-left: -4px;
	}

	/* A link, among buttons. */
	.actions a {
		padding-inline: 4px;
		font-size: 16px;
	}
</style>
