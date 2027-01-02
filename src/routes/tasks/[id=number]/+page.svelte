<script lang="ts">
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconEdit from '@tabler/icons-svelte/icons/pencil';
	import IconHighlight from '@tabler/icons-svelte/icons/highlight';
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { readTaskAsk, taskAddress, tasksAddress } from '#lib/address.ts';
	import CommentBox from '#lib/components/CommentBox.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Pictures from '#lib/components/Pictures.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { readHere } from '#lib/read-here.svelte.ts';
	import { isTaskOver, type TaskDid, type TaskEvent } from '#lib/tasks.ts';
	import type { PageProps } from './$types';
	import Related from './Related.svelte';
	import TaskComment from './TaskComment.svelte';
	import TaskSide from './TaskSide.svelte';
	import TaskText from './TaskText.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tasks);
	const task = $derived(data.task);
	const ask = $derived(readTaskAsk(page.url.searchParams));

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	let latest = $state<{ on: number; done: TaskDid | undefined }>();
	const done = $derived(latest?.on === task.id ? latest.done : form?.done);
	const say = (what: TaskDid | undefined) => (latest = { on: task.id, done: what });

	readHere(() => ({ bell: data.bell, now: data.now, kind: 'task', id: task.id }));

	let edit = $state<HTMLAnchorElement>();
	async function closeText(saved: boolean) {
		await goto(taskAddress(task.id), { replace: true, reset: false, refreshAll: saved });
		if (saved) say('saved');
		await tick();
		edit?.focus();
	}

	/** Whose account is deleted has no name any more. */
	const named = (username: string | null) => username ?? i18n.t.comments.deleted;
	function tell(event: TaskEvent): string {
		const { via } = event;
		const who = named(event.by) + (via ? ` (${i18n.t.agents.via(via)})` : '');
		if (event.what === 'moved') return t.events.moved(who, t.columns[event.column]);
		if (event.what === 'made') return t.events.made(who);
		return t.events[event.what](who, named(event.username));
	}
</script>

<svelte:head>
	<title>{task.title} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={tasksAddress()}>
	<IconBack size={20} aria-hidden="true" />{t.tasks}
</a>

<article class="card" class:highlight={task.highlight && !isTaskOver(task.column)}>
	<div class="text">
		{#if ask === 'edit'}
			<h1 class="read-out">{task.title}</h1>
			<TaskText
				{task}
				refused={form?.edit && form.title !== undefined
					? { edit: form.edit, title: form.title, body: form.body ?? '', name: form.name }
					: undefined}
				onclose={closeText}
			/>
		{:else}
			<div class="head">
				<h1>{task.title}</h1>
				<a
					bind:this={edit}
					class="edit"
					href={taskAddress(task.id, 'edit')}
					aria-label={t.edit}
					title={t.edit}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					<IconEdit size={20} aria-hidden="true" />
				</a>
			</div>
			<MetaLine>
				<span>{t.wrote(named(task.author))}</span>
				<time datetime={task.createdAt.toISOString()}>{i18n.t.ago(task.createdAt, data.now)}</time>
			</MetaLine>
			{#if task.highlight && !isTaskOver(task.column)}
				<p class="important">
					<IconHighlight size={20} aria-hidden="true" />
					<span><strong>{i18n.t.work.highlight.tag}</strong> {task.highlight.why}</span>
				</p>
			{/if}
			{#if task.written.length > 0}
				<WrittenText text={task.written} />
			{:else if task.pictures.length === 0}
				<p class="none">{t.noText}</p>
			{/if}
			<Pictures pictures={task.pictures} />
		{/if}
	</div>
	{#if data.person}
		{#key task.id}
			<TaskSide
				{task}
				who={data.person}
				labels={data.labels}
				epics={data.epics}
				github={data.github}
				freeze={data.freeze}
				tests={data.tests}
				find={data.find}
				{ask}
				{done}
				refused={latest ? undefined : form?.team}
				by={form?.by}
				ondone={say}
			/>
		{/key}
	{/if}
	{#if ask !== 'edit'}
		<div class="related">
			{#key task.id}
				<Related
					task={task.id}
					related={data.related}
					find={data.find}
					found={data.found}
					{ask}
					refused={form?.related}
				/>
			{/key}
		</div>
	{/if}
</article>

<div class="under">
	<section aria-labelledby="said-title">
		<h2 id="said-title">{t.said}</h2>
		{#if task.said.length > 0}
			<ol class="said">
				{#each task.said as comment (comment.id)}
					<li><TaskComment {comment} now={data.now} /></li>
				{/each}
			</ol>
		{/if}
		<div class="result" role="status">
			{#if done === 'commented'}
				<p><IconDone size={20} aria-hidden="true" />{t.commented}</p>
			{/if}
		</div>
		<div class="write">
			<CommentBox
				id="task-comment"
				action="?/comment"
				label={i18n.t.comments.add}
				placeholder={t.sayExample}
				describedby="task-comment-hint"
				send={i18n.t.comments.send}
				sending={i18n.t.comments.sending}
				refused={form?.why && form.comment === undefined && form.text !== undefined
					? form
					: undefined}
				ondone={() => say('commented')}
			/>
			<p id="task-comment-hint">{t.sayHint}</p>
		</div>
	</section>

	<section class="history" aria-labelledby="history-title">
		<h2 id="history-title">{t.history}</h2>
		<ol>
			{#each task.history as event (`${event.what} ${event.at.toISOString()}`)}
				<li>
					{tell(event)}
					<time datetime={event.at.toISOString()}>{i18n.t.ago(event.at, data.now)}</time>
				</li>
			{/each}
		</ol>
	</section>
</div>

<style>
	.back {
		margin-left: -2px;
	}

	/* A decision card: what there is to do on the left, where it stands on the right. */
	.card {
		display: grid;
		grid-template: auto 1fr / minmax(0, 1fr) 320px;
		gap: 24px 40px;
		margin-top: 16px;
		padding: 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.highlight {
		box-shadow: inset 0 0 0 2px var(--highlight);
	}

	/* Beside the text and what goes with the task, however long they are. */
	.card > :global(.side) {
		grid-area: 1 / 2 / 3;
	}

	.related {
		min-width: 0;
		grid-area: 2 / 1;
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

	.text > :global(div:nth-child(2)) {
		margin-top: -12px;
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

	.under section {
		min-width: 0;
	}

	.under > section > ol {
		margin-top: 4px;
	}

	.under > section > .said {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
		margin-top: 16px;
	}

	.write {
		margin-top: 16px;
	}

	.write > p {
		margin-top: 8px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	.history h2 {
		font-size: 17px;
		line-height: 30px;
	}

	.history li {
		padding-block: 10px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		overflow-wrap: anywhere;
	}

	.history time {
		display: block;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
	}

	@media (max-width: 1000px) {
		.card,
		.under {
			grid-template: none / minmax(0, 1fr);
		}

		.card {
			gap: 28px;
		}

		/* Where the task is comes before the tasks it goes with: there can be many. */
		.card > :global(.side),
		.related {
			grid-area: auto;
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
