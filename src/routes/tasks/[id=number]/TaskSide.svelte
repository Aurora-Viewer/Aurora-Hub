<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import IconLink from '@tabler/icons-svelte/icons/link';
	import IconRemove from '@tabler/icons-svelte/icons/trash';
	import IconTests from '@tabler/icons-svelte/icons/test-pipe';
	import IconUnlink from '@tabler/icons-svelte/icons/x';
	import {
		epicAddress,
		newTestAddress,
		postAddress,
		taskAddress,
		type TaskAsk
	} from '#lib/address.ts';
	import ChoiceMenu from '#lib/components/ChoiceMenu.svelte';
	import EpicMenu from '#lib/components/EpicMenu.svelte';
	import GitHubAsk from '#lib/components/GitHubAsk.svelte';
	import HolderMenu from '#lib/components/HolderMenu.svelte';
	import IssueHints from '#lib/components/IssueHints.svelte';
	import IssueLink from '#lib/components/IssueLink.svelte';
	import Labels from '#lib/components/Labels.svelte';
	import LinkedTests from '#lib/components/LinkedTests.svelte';
	import { KIND_ICONS } from '#lib/components/looks.ts';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import TakeButton from '#lib/components/TakeButton.svelte';
	import TeamBox from '#lib/components/TeamBox.svelte';
	import { readGitHubAsk, type OnGitHub, type Subject } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { notOnGitHub } from '#lib/i18n/not-on-github.ts';
	import type { Freeze, Label } from '#lib/labels.ts';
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
	import type { TestRow } from '#lib/tests.ts';

	// Where a task is, who does it and how much it matters: each word is the menu that changes it, for
	// who may. The server asks for the rights again: +page.server.ts.
	interface Props {
		task: TaskPage;
		who: Reader;
		labels: Label[];
		epics: EpicName[];
		tests: TestRow[];
		/** Once the hub is connected to it. */
		github: OnGitHub | undefined;
		freeze: Freeze | undefined;
		ask: TaskAsk | undefined;
		/** What is looked for to relate to it: a question does not take it away. */
		find: string;
		done: TaskDid | undefined;
		/** What the server refused, when the page was sent without JavaScript. */
		refused: string | undefined;
		/** What already has the issue that they wanted. */
		by: Subject | undefined;
		ondone: (done: TaskDid | undefined) => void;
	}
	let {
		task,
		who,
		labels,
		epics,
		tests,
		github,
		freeze,
		ask,
		find,
		done,
		refused,
		by,
		ondone
	}: Props = $props();
	const address = (asked?: TaskAsk) => taskAddress(task.id, asked, find);
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);

	const over = $derived(isTaskOver(task.column));
	const gives = $derived(can(who, 'assign') && !over);
	const issue = $derived(github?.issue);
	const gitHubAsk = $derived(readGitHubAsk(github, ask));

	/** What they can still take back: the newest of the two. */
	const last = $derived.by(() => {
		const { done: did } = task;
		const at = did && ('step' in did ? did.at : did.work.at);
		if (issue?.undoable && (!at || issue.at > at)) return 'issue';
		return did && ('step' in did ? did : did.work);
	});
	const said = $derived.by(() => {
		if (done === 'saved' || done === 'undone') return t.did[done];
		if (done === 'unlinked') return i18n.t.onGitHub.did[done];
		// When GitHub does not answer, it is said beside it.
		if (done === 'issued' || last === 'issue')
			return issue?.number ? i18n.t.onGitHub.did.issued : undefined;
		if (!last) return undefined;
		if ('step' in last) return t.did.movedHere(t.columns[last.column]);
		return i18n.t.work.did[last.what](last.username ?? '');
	});
	/** Not what was done before that. */
	const undoes = $derived(
		(done === 'issued' && last !== 'issue') ||
			done === 'saved' ||
			done === 'undone' ||
			done === 'unlinked'
			? undefined
			: last
	);

	let text = $state('');
	let whole = $state<HTMLElement>();
	const reasons = $derived<Record<string, string>>({
		changed: i18n.t.work.changed,
		late: i18n.t.teamHalf.late,
		number: t.link.wrong
	});
	const reason = (why: string, by?: Subject) =>
		reasons[why] ??
		notOnGitHub(i18n.t, why, { by, labels: freeze?.labels }) ??
		i18n.t.teamHalf.failed;
	let wrong = $derived(refused && reason(refused, by));

	/** What took the place of the button that was pressed. */
	async function focusOn(...whats: string[]) {
		await tick();
		const found = whats.map((what) => whole?.querySelector<HTMLElement>(what));
		found.find((one) => one)?.focus();
	}
	const leave = () => goto(address(), { replace: true, reset: false, refreshAll: true });

	const send =
		(renew: () => Promise<void>): SubmitFunction =>
		({ submitter }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			if (result.type !== 'success') {
				const why = result.type === 'failure' ? String(result.data?.['team']) : '';
				// What the page showed is old.
				if (why === 'changed' || why === 'late' || why === 'frozen') await refreshAll();
				const { by } = ((result.type === 'failure' && result.data) || {}) as { by?: Subject };
				wrong = reason(why, by);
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
		await goto(address(), { replace: true, reset: false });
		await focusOn(back);
	}
</script>

{#snippet opener(what: TaskAsk, Icon: typeof IconLink, words: string)}
	<a
		class="text-link {what}"
		href={address(what)}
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

		{#if issue?.number}
			<span>{i18n.t.onGitHub.name}</span>
			<IssueLink {issue} {who} short send={act} />
		{/if}
	</div>
	{#if issue}<IssueHints {issue} {who} mine={task.mine} />{/if}

	<div class="did">
		<div class="result" role="status">
			{#if said && !wrong && !ask}
				<p><IconDone size={20} aria-hidden="true" />{said}</p>
			{/if}
		</div>
		{#if undoes && !wrong && !ask}
			{@const action = undoes === 'issue' ? 'unlink' : 'step' in undoes ? 'undoMove' : 'undoWork'}
			<form method="POST" action="?/{action}" use:enhance={act}>
				{#if undoes !== 'issue' && 'step' in undoes}
					<input type="hidden" name="step" value={undoes.step} />
				{:else if undoes !== 'issue'}
					<input type="hidden" name="work" value={undoes.id} />
				{/if}
				<button class="text-link undo">{i18n.t.teamHalf.undo}</button>
			</form>
		{/if}
		{#if wrong && !ask}
			<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
		{/if}
	</div>

	<Labels
		labels={{ all: labels, has: task.has, frozen: !!github?.frozen }}
		{who}
		{freeze}
		mayChoose
		mayEdit={false}
	/>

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

	{#if tests.length > 0}<LinkedTests {tests} />{/if}

	{#if github && gitHubAsk}
		<GitHubAsk
			about={{ task: task.id }}
			ask={gitHubAsk}
			{github}
			{who}
			{freeze}
			{wrong}
			{find}
			send={send(leave)}
			onleave={close}
		/>
	{:else if ask === 'link'}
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
			cancel={address()}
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
			cancel={address()}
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
			{#if github?.mayStart}
				{@render opener('issue', IconGitHub, i18n.t.onGitHub.open)}
			{:else if github?.mayLink}
				{@render opener('issue-link', IconGitHub, i18n.t.teamHalf.link.open)}
			{/if}
			{#if can(who, 'create-tests')}
				<a class="text-link" href={newTestAddress({ task: task.id })}>
					<IconTests size={20} aria-hidden="true" />{i18n.t.tests.write}
				</a>
			{/if}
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

	.facts > :global(.issue) {
		min-height: 48px;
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
