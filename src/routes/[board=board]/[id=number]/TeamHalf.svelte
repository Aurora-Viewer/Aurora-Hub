<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import IconMinus from '@tabler/icons-svelte/icons/circle-minus';
	import IconHelp from '@tabler/icons-svelte/icons/help-circle';
	import IconMerge from '@tabler/icons-svelte/icons/git-merge';
	import IconMessage from '@tabler/icons-svelte/icons/message';
	import { STATUSES, type Answer, type Done, type Kind, type Status } from '#lib/board.ts';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { canUndo, mayMove, type Step } from '#lib/progress.ts';
	import { can, type Role } from '#lib/roles.ts';
	import { readAnswer } from '#lib/stay.ts';
	import TeamBox from './TeamBox.svelte';

	// What the team can do with a post, beside what everyone reads. The server asks for the rights
	// again: +page.server.ts.
	interface Props {
		post: {
			kind: Kind;
			status: Status;
			releasedIn: string | null;
			progress: Step[];
		};
		now: Date;
		role: Role;
		/** A question already waits for an answer. */
		asking: boolean;
		done: Done | undefined;
		ondone: (answer: Answer | undefined) => void;
	}
	let { post, now, role, asking, done, ondone }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.teamHalf);

	const moves = $derived(
		STATUSES.filter((to) => to !== 'declined' && mayMove(role, post.status, to))
	);
	const mayDecline = $derived(mayMove(role, post.status, 'declined'));

	type Open = 'status' | 'version' | 'notPlanned' | 'update' | 'question' | 'merge';
	let open = $state<Open>();
	let text = $state('');
	let wrong = $state<string>();
	let whole = $state<HTMLElement>();

	// The last thing done can be taken back, for a while.
	const newest = $derived(post.progress.at(-1));
	const undoable = $derived(newest?.mine && canUndo(newest.at, now) ? newest : undefined);
	const said = $derived.by(() => {
		if (done === 'undone' || done === 'asked') return t.did[done];
		if (!undoable) return undefined;
		if (undoable.status === null) return t.did.updated;
		return undoable.status === 'declined' ? t.did.declined : t.did.moved;
	});

	/** The buttons change: the focus goes to the one that takes the place of what was pressed. */
	async function focusOn(...whats: string[]) {
		await tick();
		const found = whats.map((what) => whole?.querySelector<HTMLElement>(what));
		found.find((one) => one)?.focus();
	}
	function show(one: Open, start = '') {
		open = one;
		text = start;
		wrong = undefined;
	}
	function close() {
		const was = open;
		open = undefined;
		wrong = undefined;
		void focusOn(`[data-opens="${was === 'version' ? 'status' : (was ?? '')}"]`);
	}

	const act: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			if (result.type !== 'success') {
				const why = result.type === 'failure' ? (result.data?.['team'] as string) : 'failed';
				wrong =
					why === 'version' || why === 'number'
						? t[why === 'version' ? 'version' : 'merge'].wrong
						: why === 'empty' || why === 'changed' || why === 'late'
							? t[why]
							: t.failed;
				// What the page showed is old.
				if (why === 'changed' || why === 'late') {
					open = undefined;
					await refreshAll();
				}
				return;
			}
			await refreshAll();
			const answer = readAnswer(result.data);
			ondone(answer);
			open = undefined;
			wrong = undefined;
			const { taken } = answer ?? {};
			// Taken back to write it better, most of the time.
			if (taken?.text) show(taken.status === 'declined' ? 'notPlanned' : 'update', taken.text);
			else await focusOn('.undo', '[data-opens]');
		};
</script>

{#snippet opener(one: Open, Icon: typeof IconHelp, words: string)}
	<button type="button" class="text-link" data-opens={one} onclick={() => show(one)}>
		<Icon size={20} aria-hidden="true" />{words}
	</button>
{/snippet}

<section bind:this={whole} aria-labelledby="team-title">
	<h2 id="team-title">{t.title}</h2>

	{#if open === 'version'}
		<TeamBox
			action="?/move"
			label={t.version.label}
			hint={t.version.hint}
			example={t.version.example}
			send={t.send}
			short
			bind:text
			{wrong}
			onsend={act}
			oncancel={close}
		>
			<input type="hidden" name="from" value={post.status} />
			<input type="hidden" name="to" value="released" />
		</TeamBox>
	{:else if open === 'notPlanned'}
		<TeamBox
			action="?/move"
			label={t.notPlanned.label}
			example={t.notPlanned.example}
			send={t.notPlanned.send}
			bind:text
			{wrong}
			onsend={act}
			oncancel={close}
		>
			<input type="hidden" name="from" value={post.status} />
			<input type="hidden" name="to" value="declined" />
		</TeamBox>
	{:else if open === 'update'}
		<TeamBox
			action="?/update"
			label={t.update.label}
			hint={t.update.hint}
			example={t.update.example[post.kind]}
			send={t.update.send}
			bind:text
			{wrong}
			onsend={act}
			oncancel={close}
		/>
	{:else if open === 'question'}
		<TeamBox
			action="?/ask"
			label={t.question.label[post.kind]}
			hint={asking ? t.question.again : t.question.hint}
			example={t.question.example[post.kind]}
			send={t.question.send}
			bind:text
			{wrong}
			onsend={act}
			oncancel={close}
		/>
	{:else if open === 'merge'}
		<TeamBox
			action="?/compare"
			label={t.merge.label}
			hint={t.merge.hint}
			example={t.merge.example}
			send={t.merge.send}
			short
			bind:text
			{wrong}
			onsend={act}
			oncancel={close}
		/>
	{:else}
		{#if post.status === 'declined'}
			{#if moves.length > 0}
				<form method="POST" action="?/move" use:enhance={act}>
					<input type="hidden" name="from" value={post.status} />
					<button class="button quiet" name="to" value="review" aria-describedby="reopen-hint">
						{t.reopen}
					</button>
				</form>
				<p id="reopen-hint" class="hint">{t.reopenHint}</p>
			{/if}
		{:else if moves.length > 0}
			<div class="status">
				<button
					type="button"
					class="button quiet"
					data-opens="status"
					aria-expanded={open === 'status'}
					aria-controls="team-statuses"
					onclick={() => (open = open === 'status' ? undefined : 'status')}
				>
					{t.change}<IconChevron size={20} aria-hidden="true" />
				</button>
				<form
					id="team-statuses"
					method="POST"
					action="?/move"
					hidden={open !== 'status'}
					use:enhance={act}
				>
					<input type="hidden" name="from" value={post.status} />
					{#each moves as to (to)}
						{@const look = { kind: post.kind, status: to, releasedIn: null }}
						{#if to === 'released'}
							<button type="button" onclick={() => show('version', post.releasedIn ?? '')}>
								<StatusLabel post={look} label={i18n.t.progress.parts(post.kind, to)} />
							</button>
						{:else}
							<button name="to" value={to}><StatusLabel post={look} /></button>
						{/if}
					{/each}
				</form>
			</div>
		{/if}
		{#if wrong}
			<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
		{/if}
		{#if open !== 'status'}
			<div class="more">
				{@render opener('update', IconMessage, t.update.open)}
				{#if post.status !== 'declined'}
					{@render opener('question', IconHelp, t.question.open)}
				{/if}
				{#if can(role, 'merge-duplicates')}
					{@render opener('merge', IconMerge, t.merge.open)}
				{/if}
				{#if mayDecline}{@render opener('notPlanned', IconMinus, t.notPlanned.open)}{/if}
			</div>
		{/if}
	{/if}

	<div class="said">
		<p role="status">
			{#if said && !open}<IconCheck size={20} aria-hidden="true" />{said}{/if}
		</p>
		{#if undoable && !open && done !== 'undone' && done !== 'asked'}
			<form method="POST" action="?/takeBack" use:enhance={act}>
				<input type="hidden" name="step" value={undoable.id} />
				<button class="text-link undo">{t.undo}</button>
			</form>
		{/if}
	</div>
</section>

<style>
	section {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	h2 {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.status {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.button {
		width: 100%;
		min-height: 48px;
		font-size: 16px;
	}

	#team-statuses:not([hidden]) {
		display: flex;
		flex-direction: column;
	}

	#team-statuses button {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 12px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		font-size: 16px;
		cursor: pointer;
	}

	#team-statuses button:hover {
		background: var(--surface-2);
	}

	.more {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.wrong,
	.said p {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.wrong {
		color: var(--danger);
	}

	.said p > :global(svg) {
		color: var(--success);
	}

	.said .text-link {
		margin-left: 24px;
	}
</style>
