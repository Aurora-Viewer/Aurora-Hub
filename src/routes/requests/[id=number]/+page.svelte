<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import ClosedRequest from '#lib/components/ClosedRequest.svelte';
	import MessageLine from '#lib/components/MessageLine.svelte';
	import { sayWhy } from '#lib/components/refused.ts';
	import ReplyBox from '#lib/components/ReplyBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { tellRead } from '#lib/read.ts';
	import type { RequestAnswer } from '#lib/requests.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.requests);
	const request = $derived(data.request);

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	let latest = $state<{ on: number; answer: RequestAnswer }>();
	const answer = $derived(latest?.on === request.id ? latest.answer : (form ?? undefined));
	const done = $derived.by(() => {
		if (answer) return 'done' in answer ? answer.done : undefined;
		return page.state.done === 'created' ? 'sent' : undefined;
	});
	const refused = $derived(answer && 'why' in answer ? answer : undefined);

	// The box, or what takes its place once the request is closed.
	let box = $state<{ focus: () => void }>();
	let closed = $state<{ focus: () => void }>();
	const send: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const said =
				result.type === 'success' || result.type === 'failure'
					? (result.data as RequestAnswer)
					: { why: 'failed' as const };
			if (result.type !== 'error') await refreshAll();
			latest = { on: request.id, answer: said };
			await tick();
			// The button that was pressed is gone: what takes its place gets the focus.
			(closed ?? box)?.focus();
		};

	// Its news is read once the page is there: pointing at a link already asks for the page.
	let told = '';
	$effect(() => {
		const { now } = data;
		const { id } = request;
		const news = data.bell?.rows.some(
			(row) => row.kind === 'request' && row.id === id && row.unread
		);
		const once = `${String(id)} ${now.toISOString()}`;
		if (!news || told === once) return;
		told = once;
		void tellRead({ request: id, at: now });
	});
</script>

<svelte:head>
	<title>{request.subject} · {i18n.t.siteName}</title>
</svelte:head>

<section aria-labelledby="subject">
	<div class="top">
		<h2 id="subject">{request.subject}</h2>
		{#if !request.closed && !data.readOnly}
			<form method="POST" action="?/close" use:enhance={send}>
				<button class="button quiet">{t.solved}</button>
			</form>
		{/if}
	</div>

	<ol>
		{#each request.messages as message (message.id)}
			<li><MessageLine {message} now={data.now} /></li>
		{/each}
	</ol>

	{#if request.closed}
		{@const { at, solved, until } = request.closed}
		{@const ago = i18n.t.ago(at, data.now)}
		<ClosedRequest
			bind:this={closed}
			words={done === 'closed' ? t.did.closed : t.closed[solved ? 'solved' : 'team'](ago)}
			until={data.readOnly ? undefined : until ? t.until(i18n.t.day(until, data.now)) : t.over}
			action="?/reopen"
			{send}
			just={done === 'closed'}
			may={until !== undefined && !data.readOnly}
		/>
	{:else}
		<div role="status">
			{#if done === 'sent' || done === 'reopened'}
				<p class="done"><IconDone size={20} aria-hidden="true" />{t.did[done]}</p>
			{/if}
		</div>
		{#if !data.readOnly || refused?.text}
			{#key request.id}
				<ReplyBox
					bind:this={box}
					action="?/say"
					label={t.reply}
					placeholder={t.replyExample}
					send={t.send}
					refused={latest ? undefined : refused}
					ondone={(said: RequestAnswer) => {
						latest = { on: request.id, answer: said };
					}}
				/>
			{/key}
		{/if}
	{/if}
	{#if latest && refused}
		<p class="done wrong" role="alert">
			<IconAlert size={20} aria-hidden="true" />{sayWhy(i18n.t, refused)}
		</p>
	{/if}
</section>

<style>
	section {
		min-width: 0;
		display: flex;
		flex-direction: column;
		padding: 28px 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 8px 24px;
	}

	h2 {
		min-width: 0;
		padding-block: 7px;
		overflow-wrap: anywhere;
	}

	.top form {
		flex: none;
	}

	.top .button {
		min-height: 44px;
		padding-inline: 20px;
	}

	ol {
		margin-block: 8px 12px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.done {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		margin-bottom: 12px;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.done > :global(svg) {
		margin-top: 2px;
		color: var(--success);
	}

	.wrong,
	.wrong > :global(svg) {
		margin-block: 12px 0;
		color: var(--danger);
	}

	@media (max-width: 700px) {
		section {
			padding: 16px;
		}

		.top {
			flex-wrap: wrap;
		}
	}
</style>
