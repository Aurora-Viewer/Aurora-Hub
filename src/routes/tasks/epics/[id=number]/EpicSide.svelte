<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import IconClose from '@tabler/icons-svelte/icons/circle-check';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import IconReopen from '@tabler/icons-svelte/icons/arrow-back-up';
	import { epicAddress, type TaskAsk } from '#lib/address.ts';
	import Asking from '#lib/components/Asking.svelte';
	import GitHubAsk from '#lib/components/GitHubAsk.svelte';
	import IssueHints from '#lib/components/IssueHints.svelte';
	import IssueLink from '#lib/components/IssueLink.svelte';
	import Labels from '#lib/components/Labels.svelte';
	import TeamBox from '#lib/components/TeamBox.svelte';
	import { readGitHubAsk, type OnGitHub } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Freeze, Label } from '#lib/labels.ts';
	import type { Reader } from '#lib/moderation.ts';
	import { can } from '#lib/roles.ts';
	import type { EpicPage } from '#lib/tasks.ts';
	import EpicProgress from '../EpicProgress.svelte';

	// How far an epic is, who answers for it, and what can be done with it. The server asks for the
	// right again: +page.server.ts.
	interface Props {
		epic: EpicPage;
		who: Reader;
		labels: Label[];
		/** Once the hub is connected to it. */
		github: OnGitHub | undefined;
		freeze: Freeze | undefined;
		/** It can be changed, by this person. */
		changes: boolean;
		now: Date;
		ask: TaskAsk | undefined;
		wrong: string | undefined;
		send: SubmitFunction;
		/** Takes the question away. */
		onleave: (back: string) => Promise<void>;
	}
	let { epic, who, labels, github, freeze, changes, now, ask, wrong, send, onleave }: Props =
		$props();
	const i18n = getI18n();
	const t = $derived(i18n.t.epics);

	const issue = $derived(github?.issue);
	const gitHubAsk = $derived(readGitHubAsk(github, ask));

	let text = $state('');
	/** What is still open in it, which would leave it. */
	const open = $derived(epic.items.filter(({ over }) => !over).length);
</script>

<div class="side">
	<h2 class="read-out">{i18n.t.tasks.about}</h2>
	<!-- An empty one says it under this card, with what to do about it. -->
	{#if epic.total > 0}<EpicProgress {epic} />{/if}

	{#if ask !== 'edit'}
		<dl>
			<dt>{t.owner}</dt>
			<dd class:none={!epic.owner}>{epic.owner?.username ?? i18n.t.work.nobody}</dd>
			<dt>{t.release}</dt>
			<dd class:none={!epic.release}>{epic.release ?? t.noRelease}</dd>
			{#if issue?.number}
				<dt>{i18n.t.onGitHub.name}</dt>
				<dd><IssueLink {issue} {who} short {send} /></dd>
			{/if}
		</dl>
		<!-- An epic has an owner: nobody takes it, so nobody is asked to link their account. -->
		{#if issue}<IssueHints {issue} {who} mine={false} />{/if}
	{/if}

	<Labels
		labels={{ all: labels, has: epic.has, frozen: !!github?.frozen }}
		{who}
		{freeze}
		mayChoose={changes}
		mayEdit={false}
	/>

	{#if epic.closedAt}
		<div class="actions">
			<p>{t.closedOn(i18n.t.day(epic.closedAt, now))}</p>
			{#if can(who, 'epics')}
				<form method="POST" action="?/reopen" use:enhance={send}>
					<button class="text-link">
						<IconReopen size={20} aria-hidden="true" />{t.reopen}
					</button>
				</form>
			{/if}
		</div>
	{:else if github && gitHubAsk}
		<GitHubAsk
			about={{ epic: epic.id }}
			ask={gitHubAsk}
			{github}
			{who}
			{freeze}
			{wrong}
			{send}
			{onleave}
		/>
	{:else if changes && ask === 'highlight'}
		<TeamBox
			action="?/highlight"
			label={i18n.t.work.highlight.label}
			hint={i18n.t.work.highlight.hint}
			example={i18n.t.work.highlight.example}
			send={i18n.t.work.highlight.open}
			bind:text
			{wrong}
			onsend={send}
			cancel={epicAddress(epic.id)}
			oncancel={() => void onleave('.highlight')}
		>
			<input type="hidden" name="wanted" value="yes" />
		</TeamBox>
	{:else if changes && ask === 'close' && open > 0}
		<Asking
			question={t.ask(open)}
			yes={t.yes}
			action="?/close"
			{send}
			cancel={epicAddress(epic.id)}
			oncancel={() => void onleave('.close')}
		>
			<input type="hidden" name="open" value={open} />
		</Asking>
	{:else if changes}
		<div class="actions">
			{#if epic.highlight}
				<form method="POST" action="?/highlight" use:enhance={send}>
					<button class="text-link">
						<IconHighlight size={20} aria-hidden="true" />{i18n.t.work.highlight.remove}
					</button>
				</form>
			{:else}
				<a
					class="text-link highlight"
					href={epicAddress(epic.id, { ask: 'highlight' })}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
					onclick={() => (text = '')}
				>
					<IconHighlight size={20} aria-hidden="true" />{i18n.t.work.highlight.open}
				</a>
			{/if}
			{#if github?.mayStart || github?.mayLink}
				{@const what = github.mayStart ? 'issue' : 'issue-link'}
				<a
					class="text-link {what}"
					href={epicAddress(epic.id, { ask: what })}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					<IconGitHub size={20} aria-hidden="true" />{what === 'issue'
						? i18n.t.onGitHub.open
						: i18n.t.teamHalf.link.open}
				</a>
			{/if}
			{#if open > 0}
				<a
					class="text-link close"
					href={epicAddress(epic.id, { ask: 'close' })}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					<IconClose size={20} aria-hidden="true" />{t.close}
				</a>
			{:else}
				<form method="POST" action="?/close" use:enhance={send}>
					<input type="hidden" name="open" value="0" />
					<button class="text-link"><IconClose size={20} aria-hidden="true" />{t.close}</button>
				</form>
			{/if}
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

	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 8px 16px;
		margin: 0;
		font-size: 16px;
		line-height: 22px;
	}

	dt {
		color: var(--text-2);
		font-size: 15px;
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.none {
		color: var(--text-3);
	}

	.actions {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding-top: 8px;
		border-top: 1px solid var(--divider);
	}

	.actions p {
		padding-top: 4px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	/* Their icons start where the rest does. */
	.actions .text-link {
		margin-left: -4px;
	}

	/* A link, among buttons. */
	.actions a {
		padding-inline: 4px;
		font-size: 16px;
	}
</style>
