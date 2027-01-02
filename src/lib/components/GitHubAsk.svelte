<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { epicAddress, taskAddress, type TaskAsk } from '#lib/address.ts';
	import type { GitHubAsk, OnGitHub, Subject } from '#lib/github.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Freeze } from '#lib/labels.ts';
	import type { Holder } from '#lib/roles.ts';
	import StartIssue from './StartIssue.svelte';
	import TeamBox from './TeamBox.svelte';

	// How a task or an epic gets its issue on GitHub: a new one, or one that is there already.
	interface Props {
		about: Exclude<Subject, number>;
		ask: GitHubAsk;
		github: OnGitHub;
		who: Holder;
		freeze: Freeze | undefined;
		wrong: string | undefined;
		/** What is looked for on the page of the task: the question does not take it away. */
		find?: string;
		send: SubmitFunction;
		/** Takes the question away, and gives what opened it. */
		onleave: (back: string) => Promise<void> | void;
	}
	let { about, ask, github, who, freeze, wrong, find, send, onleave }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.teamHalf.link);

	const address = (asked?: TaskAsk) =>
		'task' in about
			? taskAddress(about.task, asked, find)
			: epicAddress(about.epic, { ask: asked });
	const leave = () => void onleave(github.mayStart ? 'a.issue' : 'a.issue-link');
	let text = $state('');
</script>

{#if ask === 'issue'}
	<StartIssue
		action="?/issue"
		hint={i18n.t.onGitHub.hint}
		{who}
		needs={github.frozen ? freeze?.labels : undefined}
		{wrong}
		{send}
		cancel={address()}
		oncancel={leave}
		link={github.mayLink ? address('issue-link') : undefined}
	/>
{:else}
	<TeamBox
		action="?/issueLink"
		label={t.label}
		hint={i18n.t.onGitHub.linkHint}
		example={t.example}
		send={t.send}
		short
		bind:text
		{wrong}
		onsend={send}
		cancel={address()}
		oncancel={leave}
	/>
{/if}
