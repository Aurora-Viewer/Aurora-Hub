<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/check';
	import IconIsDone from '@tabler/icons-svelte/icons/circle-check';
	import IconLock from '@tabler/icons-svelte/icons/lock';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { archiveAddress, entryAddress } from '#lib/address.ts';
	import { callEntry } from '#lib/archive.ts';
	import Bubble from '#lib/components/Bubble.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import PriorityLabel from '#lib/components/PriorityLabel.svelte';
	import WrittenText from '#lib/components/WrittenText.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	// An entry of the archive: all that it had, and nothing to change. It can only be done.
	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.archive);
	const name = $derived(callEntry(data.number));
	const entry = $derived(data.found.is === 'there' ? data.found.entry : undefined);

	let failed = $state(false);
	// It was about the entry of before.
	afterNavigate(() => (failed = false));
	const why = $derived.by(() => {
		if (failed) return i18n.t.teamHalf.failed;
		if (!form || !('why' in form)) return undefined;
		return form.why === 'already' ? t.already : i18n.t.teamHalf.late;
	});
	const send: SubmitFunction =
		() =>
		async ({ result, update }) => {
			failed = result.type === 'error';
			if (failed) return;
			// "Someone already took it out": the page then says that it is done.
			await update({ refreshAll: true });
			await tick();
			document.querySelector<HTMLElement>('.undo, .finish')?.focus();
		};
</script>

<svelte:head>
	<title>{entry?.title ?? name} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={archiveAddress()}>
	<IconBack size={20} aria-hidden="true" />{t.title}
</a>

{#snippet wrong()}
	{#if why}
		<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{why}</p>
	{/if}
{/snippet}

{#if entry}
	<article class="card">
		<div class="text">
			<h1>{entry.title}</h1>
			<MetaLine>
				<span>{name}</span>
				<time datetime={entry.at.toISOString()}>{t.written(i18n.t.ago(entry.at, data.now))}</time>
			</MetaLine>
			{#if entry.written.length > 0}
				<WrittenText text={entry.written} />
			{:else}
				<p class="nothing">{i18n.t.tasks.noText}</p>
			{/if}
		</div>
		<div class="side">
			<h2 class="read-out">{i18n.t.tasks.about}</h2>
			<dl>
				<div class="fact">
					<dt>{i18n.t.tasks.column}</dt>
					<dd>{i18n.t.tasks.columns[entry.column]}</dd>
				</div>
				<div class="fact">
					<dt>{i18n.t.tasks.priority}</dt>
					<dd>
						{#if entry.priority === 'urgent' || entry.priority === 'high'}
							<PriorityLabel priority={entry.priority} />
						{:else if entry.priority}
							{i18n.t.tasks.priorities[entry.priority]}
						{:else}
							<span class="nothing">{i18n.t.tasks.noPriority}</span>
						{/if}
					</dd>
				</div>
				{#if entry.epic}
					<div class="fact">
						<dt>{i18n.t.tasks.epic}</dt>
						<dd>{entry.epic}</dd>
					</div>
				{/if}
				{#if entry.labels.length > 0}
					<div class="fact">
						<dt>{i18n.t.labels.title}</dt>
						<dd>{entry.labels.join(' · ')}</dd>
					</div>
				{/if}
				{#if entry.links.length > 0}
					<div class="fact">
						<dt>{t.links}</dt>
						<dd class="links">
							{#each entry.links as { number, title, done } (number)}
								{#if title}
									<a href={entryAddress(number)}><strong>{callEntry(number)}</strong> {title}</a>
								{:else}
									<span class="nothing">{t.over(callEntry(number), done)}</span>
								{/if}
							{/each}
						</dd>
					</div>
				{/if}
			</dl>
			<form method="POST" action="?/done" use:enhance={send}>
				<input type="hidden" name="entry" value={data.number} />
				<button class="button finish"><IconDone size={20} aria-hidden="true" />{t.done}</button>
			</form>
			{@render wrong()}
			<p class="hint"><IconLock size={18} aria-hidden="true" />{t.readOnly(name)}</p>
		</div>
	</article>

	{#if entry.comments.length > 0}
		<section aria-labelledby="said-title">
			<h2 id="said-title">{i18n.t.tasks.said}</h2>
			<ol>
				{#each entry.comments as { at, written }, turn (turn)}
					<li>
						<Bubble
							username={null}
							photo={null}
							mine={false}
							name={i18n.t.brought.team}
							{at}
							now={data.now}
						>
							<WrittenText text={written} />
						</Bubble>
					</li>
				{/each}
			</ol>
		</section>
	{/if}
{:else if data.found.is === 'done'}
	<div class="over">
		<h1><IconIsDone size={28} aria-hidden="true" />{t.isDone(name)}</h1>
		<p>
			{t.leftAt(i18n.t.ago(data.found.at, data.now))}
			{#if data.canUndo}{t.canUndo}{/if}
		</p>
		{#if data.canUndo}
			<form method="POST" action="?/putBack" use:enhance={send}>
				<input type="hidden" name="entry" value={data.number} />
				<button class="button quiet undo">{i18n.t.teamHalf.undo}</button>
			</form>
		{/if}
		{@render wrong()}
	</div>
{:else}
	<div class="over">
		<h1>{t.never(name)}</h1>
		<p>{t.neverHint}</p>
	</div>
{/if}

<style>
	.back {
		margin-left: -2px;
	}

	/* As the page of a task: the text on the left, what is known of it on the right. */
	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 320px;
		gap: 40px;
		margin-top: 16px;
		padding: 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.text > :global(div:nth-child(2)) {
		margin-top: -12px;
	}

	h1 {
		min-width: 0;
		font-size: 28px;
		line-height: 36px;
		overflow-wrap: anywhere;
	}

	.nothing {
		color: var(--text-3);
	}

	.side {
		min-width: 0;
	}

	dl,
	dd {
		margin: 0;
	}

	.fact {
		grid-template-columns: 92px minmax(0, 1fr);
	}

	dd {
		min-width: 0;
		color: var(--text);
		overflow-wrap: anywhere;
	}

	.links {
		display: grid;
		gap: 8px;
	}

	.links a {
		color: var(--text);
	}

	.links strong {
		color: var(--teal);
		font-weight: 600;
	}

	.finish {
		width: 100%;
		margin-top: 16px;
	}

	.hint {
		display: flex;
		gap: 8px;
		margin-top: 16px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.hint > :global(svg) {
		margin-top: 2px;
	}

	section {
		max-width: calc(100% - 360px);
		margin-top: 48px;
		padding-left: 32px;
	}

	ol {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
		margin-top: 16px;
	}

	.over {
		max-width: 720px;
		margin-top: 24px;
	}

	.over h1 {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.over h1 > :global(svg) {
		color: var(--success);
	}

	.over p:not(.result) {
		margin-top: 8px;
		color: var(--text-2);
	}

	.over form {
		margin-top: 20px;
	}

	@media (max-width: 1000px) {
		.card {
			grid-template-columns: minmax(0, 1fr);
			gap: 28px;
		}

		section {
			max-width: none;
		}
	}

	@media (max-width: 700px) {
		.card {
			margin-inline: -8px;
			padding: 24px 16px;
		}

		section {
			padding-left: 0;
		}
	}
</style>
