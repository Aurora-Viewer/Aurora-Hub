<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconChevron from '@tabler/icons-svelte/icons/chevron-down';
	import IconCheck from '@tabler/icons-svelte/icons/circle-check';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconMinus from '@tabler/icons-svelte/icons/circle-minus';
	import IconHide from '@tabler/icons-svelte/icons/eye-off';
	import IconHelp from '@tabler/icons-svelte/icons/help-circle';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import IconLink from '@tabler/icons-svelte/icons/link';
	import IconUnlink from '@tabler/icons-svelte/icons/unlink';
	import IconMerge from '@tabler/icons-svelte/icons/git-merge';
	import IconMessage from '@tabler/icons-svelte/icons/message';
	import { backFromLinking } from '#lib/address.ts';
	import { STATUSES, type Answer, type Done, type Kind, type Status } from '#lib/board.ts';
	import Asking from '#lib/components/Asking.svelte';
	import HolderMenu from '#lib/components/HolderMenu.svelte';
	import Labels from '#lib/components/Labels.svelte';
	import StatusLabel from '#lib/components/StatusLabel.svelte';
	import TakeButton from '#lib/components/TakeButton.svelte';
	import TeamBox from '#lib/components/TeamBox.svelte';
	import type { IssueLine } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Freeze, PostLabels } from '#lib/labels.ts';
	import { mayHide, type Reader } from '#lib/moderation.ts';
	import { canUndo, isOver, mayMove, type Step } from '#lib/progress.ts';
	import { can } from '#lib/roles.ts';
	import { readAnswer, stay } from '#lib/stay.ts';
	import { isToDo, type PostWork } from '#lib/work.ts';
	import type { PostPlan as Plan } from '#lib/tasks.ts';
	import { askAddress, bring, focusOn as focusOnId, leave, readAsked } from './hiding.ts';
	import PostPlan from './PostPlan.svelte';

	// What the team can do with a post, beside what everyone reads. The server asks for the rights
	// again: +page.server.ts.
	interface Props {
		post: {
			id: number;
			kind: Kind;
			mine: boolean;
			fromTeam: boolean;
			status: Status;
			releasedIn: string | null;
			progress: Step[];
		};
		now: Date;
		who: Reader;
		/** For who works with GitHub. */
		github: { connected: boolean; issue: IssueLine | undefined } | undefined;
		labels: PostLabels | undefined;
		freeze: Freeze | undefined;
		work: PostWork;
		/** For who manages tasks. */
		plan: Plan | undefined;
		/** A question already waits for an answer. */
		asking: boolean;
		done: Done | undefined;
		ondone: (answer: Answer | undefined) => void;
	}
	let { post, now, who, github, labels, freeze, work, plan, asking, done, ondone }: Props =
		$props();
	const i18n = getI18n();
	const t = $derived(i18n.t.teamHalf);

	const moves = $derived(
		STATUSES.filter((to) => to !== 'declined' && mayMove(who, post.status, to))
	);
	const mayDecline = $derived(mayMove(who, post.status, 'declined'));

	// The team says yes, and the post gets its issue on GitHub.
	const issue = $derived(github?.issue);
	const mayGive = $derived(!!github?.connected && !issue?.open && post.status !== 'declined');
	const mayStart = $derived(mayGive && !isOver(post.status) && can(who, 'approve-posts'));
	const mayLink = $derived(mayGive && can(who, 'link-github'));
	/** The labels it takes to start during the freeze, when it has none of them. */
	const needs = $derived(labels?.frozen ? freeze?.labels : undefined);
	const stopped = $derived(!!needs && !can(who, 'freeze'));

	const mayHideIt = $derived(mayHide(who, post));
	const hiding = $derived(mayHideIt && readAsked() === 'post');

	// Who gives work says who does it and what matters most. The others can only take it.
	const mayHighlight = $derived(can(who, 'assign') && isToDo(post.status));
	const highlighting = $derived(mayHighlight && page.url.searchParams.has('highlight'));

	type Open =
		'start' | 'link' | 'status' | 'version' | 'notPlanned' | 'update' | 'question' | 'merge';
	let open = $state<Open>();
	let text = $state('');
	let wrong = $state<string>();
	let whole = $state<HTMLElement>();
	/** Nothing is asked. */
	const quiet = $derived(!open && !hiding && !highlighting);

	// The last thing done can be taken back, for a while.
	const newest = $derived(post.progress.at(-1));
	const undoable = $derived(newest?.mine && canUndo(newest.at, now) ? newest : undefined);
	const last = $derived(
		// A status that came with something else goes with it.
		[
			{ is: 'work', at: work.done?.at },
			{ is: 'step', at: undoable?.at },
			{ is: 'issue', at: issue?.undoable ? issue.at : undefined }
		]
			.filter(({ at }) => at)
			.toSorted((a, b) => Number(b.at) - Number(a.at))[0]?.is
	);
	const said = $derived.by(() => {
		if (done === 'undone' || done === 'asked' || done === 'unlinked') return t.did[done];
		// When GitHub does not answer, it is said beside the title.
		if (done === 'started' && issue?.number) return t.did.started;
		if (last === 'work' && work.done)
			return i18n.t.work.did[work.done.what](work.done.username ?? '');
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
	async function begin() {
		if (stopped) return;
		show('start');
		await focusOn('.start .button');
	}
	function close() {
		const was = open;
		open = undefined;
		wrong = undefined;
		const from = was === 'version' ? 'status' : (was ?? '');
		void focusOn(`[data-opens="${from}"]`, '[data-opens]');
	}

	const reasons = $derived<Record<string, string>>({
		version: t.version.wrong,
		number: t.merge.wrong,
		issue: t.link.wrong,
		away: t.link.away,
		empty: t.empty,
		changed: t.changed,
		late: t.late,
		frozen: i18n.t.freeze.stopped(freeze?.labels ?? []),
		held: i18n.t.work.changed
	});

	const send =
		(renew: () => Promise<void>): SubmitFunction =>
		({ submitter }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			if (result.type !== 'success') {
				const why = result.type === 'failure' ? (result.data?.['team'] as string) : 'failed';
				const taken = result.type === 'failure' ? Number(result.data?.['post']) : 0;
				wrong = why === 'taken' ? t.link.taken(taken) : (reasons[why] ?? t.failed);
				// What the page showed is old.
				if (why === 'changed' || why === 'late' || why === 'frozen' || why === 'held') {
					open = undefined;
					await refreshAll();
				}
				return;
			}
			await renew();
			const answer = readAnswer(result.data);
			ondone(answer);
			open = undefined;
			wrong = undefined;
			const { taken } = answer ?? {};
			// Taken back to write it better, most of the time.
			if (taken?.text) show(taken.status === 'declined' ? 'notPlanned' : 'update', taken.text);
			// A menu saves by itself, and it is still there.
			else if (submitter) await focusOn('.undo', '[data-opens]');
		};
	const act = send(refreshAll);

	async function closeHighlight() {
		wrong = undefined;
		await goto(askAddress(post), { replace: true, reset: false });
		await focusOnId('highlight-post');
	}
	function hidden(answer: Answer | undefined) {
		ondone(answer);
		void focusOnId('not-shown');
	}
</script>

{#snippet opener(one: Open, Icon: typeof IconHelp, words: string)}
	<button type="button" class="text-link" data-opens={one} onclick={() => show(one)}>
		<Icon size={20} aria-hidden="true" />{words}
	</button>
{/snippet}

<section bind:this={whole} aria-labelledby="team-title">
	<div class="head">
		<h2 id="team-title">{t.title}</h2>
		{#if issue?.number && issue.address}
			<p class="issue">
				<a href={issue.address} target="_blank" rel="external noopener">
					<IconGitHub size={18} aria-hidden="true" />{t.issue.number(issue.number)}
				</a>
				{#if issue.is === 'closed'}<span>{t.issue.closed}</span>{/if}
				{#if !issue.made && can(who, 'link-github')}
					<button class="unlink" form="unlink" aria-label={t.link.unlink} title={t.link.unlink}>
						<IconUnlink size={18} aria-hidden="true" />
					</button>
				{/if}
			</p>
		{/if}
	</div>
	{#if issue}<form id="unlink" method="POST" action="?/unlink" hidden use:enhance={act}></form>{/if}
	{#if issue?.is === 'waiting' || issue?.is === 'refused'}
		<p class="hint">{t.issue[issue.is]}</p>
	{/if}
	{#if issue?.unlinked && work.mine}
		<p class="hint">
			<a class="text-link" href={backFromLinking()}>{t.issue.linkYours}</a>
		</p>
	{:else if issue?.unlinked && can(who, 'assign')}
		<p class="hint">{t.issue.nobody(issue.unlinked)}</p>
	{/if}

	{#if work.highlight}
		<p class="important">
			<IconHighlight size={20} aria-hidden="true" />
			<span><strong>{i18n.t.work.highlight.tag}</strong> {work.highlight.why}</span>
		</p>
	{/if}

	{#if hiding}
		<Asking
			question={i18n.t.hiding.askPost}
			yes={i18n.t.hiding.yes}
			action="?/hide"
			send={stay(hidden, () => bring(post))}
			cancel={askAddress(post)}
			oncancel={() => void leave(post, 'post')}
		/>
	{:else if highlighting}
		<TeamBox
			action="?/highlight"
			label={i18n.t.work.highlight.label}
			hint={i18n.t.work.highlight.hint}
			example={i18n.t.work.highlight.example}
			send={i18n.t.work.highlight.open}
			bind:text
			{wrong}
			onsend={send(() => bring(post))}
			cancel={askAddress(post)}
			oncancel={() => void closeHighlight()}
		>
			<input type="hidden" name="wanted" value="yes" />
		</TeamBox>
	{:else if open === 'start'}
		<form method="POST" action="?/start" class="start" use:enhance={act}>
			<p class="ask" id="start-ask">{needs ? i18n.t.freeze.ask(needs) : t.start.ask}</p>
			{#if needs}<input type="hidden" name="anyway" value="yes" />{/if}
			<p class="hint">{t.start.hint}</p>
			{#if wrong}
				<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
			{/if}
			<div class="buttons">
				<button class="button" aria-describedby="start-ask">
					{needs ? i18n.t.freeze.yes : t.start.yes}
				</button>
				<button type="button" class="text-link" onclick={close}>{t.cancel}</button>
			</div>
			{#if mayLink}
				<button type="button" class="text-link there" onclick={() => show('link')}>
					{t.start.there}
				</button>
			{/if}
		</form>
	{:else if open === 'link'}
		<TeamBox
			action="?/link"
			label={t.link.label}
			hint={t.link.hint}
			example={t.link.example}
			send={t.link.send}
			short
			bind:text
			{wrong}
			onsend={act}
			oncancel={close}
		/>
	{:else if open === 'version'}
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
		{:else}
			{#if mayStart}
				<button
					type="button"
					class={['button', { stopped }]}
					data-opens="start"
					aria-disabled={stopped}
					aria-describedby={stopped ? 'start-stopped' : undefined}
					onclick={() => void begin()}
				>
					{t.start.open[post.kind]}
				</button>
				{#if stopped && needs}
					<p id="start-stopped" class="hint">{i18n.t.freeze.stopped(needs)}</p>
				{/if}
			{/if}
			{#if work.workers && isToDo(post.status)}
				<HolderMenu
					about={post.id}
					holder={work.holder}
					workers={work.workers}
					label={i18n.t.work.who}
					action="?/assign"
					send={act}
				/>
			{:else if work.mayTake && !work.holder && isToDo(post.status)}
				<TakeButton about={post.id} mine={false} main={!mayStart} action="?/assign" send={act} />
			{/if}
		{/if}
		{#if post.status !== 'declined' && moves.length > 0}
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
				{#if work.mine && !work.workers}
					<TakeButton about={post.id} mine action="?/assign" send={act} />
				{/if}
				{@render opener('update', IconMessage, t.update.open)}
				{#if post.status !== 'declined'}
					{@render opener('question', IconHelp, t.question.open)}
				{/if}
				{#if mayHighlight && work.highlight}
					<form method="POST" action="?/highlight" use:enhance={act}>
						<button class="text-link">
							<IconHighlight size={20} aria-hidden="true" />{i18n.t.work.highlight.remove}
						</button>
					</form>
				{:else if mayHighlight}
					<a
						class="text-link"
						id="highlight-post"
						href={askAddress(post, 'highlight')}
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
						onclick={() => (text = '')}
					>
						<IconHighlight size={20} aria-hidden="true" />{i18n.t.work.highlight.open}
					</a>
				{/if}
				{#if can(who, 'merge-duplicates')}
					{@render opener('merge', IconMerge, t.merge.open)}
				{/if}
				{#if mayLink && (!mayStart || stopped)}{@render opener('link', IconLink, t.link.open)}{/if}
				{#if mayDecline}{@render opener('notPlanned', IconMinus, t.notPlanned.open)}{/if}
				{#if mayHideIt}
					<a
						class="text-link"
						id="hide-post"
						href={askAddress(post, 'post')}
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
					>
						<IconHide size={20} aria-hidden="true" />{i18n.t.hiding.post}
					</a>
				{/if}
			</div>
		{/if}
	{/if}

	<div class="said">
		<p role="status">
			{#if said && quiet}<IconCheck size={20} aria-hidden="true" />{said}{/if}
		</p>
		{#if last === 'issue' && quiet}
			<!-- The status did not change: only the issue is taken back. -->
			<button class="text-link undo" form="unlink">{t.undo}</button>
		{:else if last === 'work' && work.done && quiet && done !== 'undone' && done !== 'asked'}
			<form method="POST" action="?/undoWork" use:enhance={act}>
				<input type="hidden" name="work" value={work.done.id} />
				<button class="text-link undo">{t.undo}</button>
			</form>
		{:else if undoable && quiet && done !== 'undone' && done !== 'asked'}
			<form method="POST" action="?/takeBack" use:enhance={act}>
				<input type="hidden" name="step" value={undoable.id} />
				<button class="text-link undo">{t.undo}</button>
			</form>
		{/if}
	</div>

	{#if labels}<Labels {labels} {who} {freeze} />{/if}
	{#if plan}<PostPlan {plan} send={act} />{/if}
</section>

<style>
	section {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.head,
	.issue,
	.issue a {
		display: flex;
		align-items: center;
	}

	.head {
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 16px;
	}

	.issue {
		gap: 0 8px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.issue a {
		gap: 6px;
		font-weight: 600;
	}

	.unlink {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		margin-block: -5px;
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

	.start {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}

	.ask {
		font-weight: 600;
	}

	/* Under the words above it. */
	.there {
		margin-left: -4px;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
		margin-top: 4px;
	}

	.buttons .button {
		width: auto;
		padding-inline: 20px;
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

	/* A link, among buttons. */
	.more a {
		padding-inline: 4px;
		font-size: 16px;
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
