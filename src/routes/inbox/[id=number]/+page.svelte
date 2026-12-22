<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { REQUEST_LOOKS } from '#lib/components/looks.ts';
	import ChoiceMenu from '#lib/components/ChoiceMenu.svelte';
	import ClosedRequest from '#lib/components/ClosedRequest.svelte';
	import MessageLine from '#lib/components/MessageLine.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { tellRead } from '#lib/read.ts';
	import { TOPICS, writeInboxSearch, type RequestAnswer } from '#lib/requests.ts';
	import type { PageProps } from './$types';
	import AnswerBox from './AnswerBox.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.inbox);
	const request = $derived(data.request);
	const holder = $derived(request.holder);
	const look = $derived(REQUEST_LOOKS[request.state]);
	const Icon = $derived(look.icon);

	/** The address of a button, with the list as it is. */
	const action = (name: string) => {
		const search = writeInboxSearch(data.search);
		return search ? `?/${name}&${search}` : `?/${name}`;
	};

	// What the last button did, said until another one does something. Without JavaScript, it comes
	// with the page.
	let latest = $state<{ on: number; answer: RequestAnswer }>();
	const answer = $derived(latest?.on === request.id ? latest.answer : (form ?? undefined));
	const done = $derived(answer && 'done' in answer ? answer.done : undefined);
	const refused = $derived(answer && 'why' in answer ? answer : undefined);
	const said = $derived(done === 'sent' ? t.did.sent(request.author) : done && t.did[done]);

	let decision = $state<HTMLElement>();
	// The box, or what takes its place once the request is closed.
	let box = $state<{ focus: () => void }>();
	let closed = $state<{ focus: () => void }>();
	const send: SubmitFunction =
		({ action: { search } }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const came =
				result.type === 'success' || result.type === 'failure'
					? (result.data as RequestAnswer)
					: { why: 'failed' as const };
			if (result.type !== 'error') await refreshAll();
			latest = { on: request.id, answer: came };
			await tick();
			// The button that was pressed is gone: what takes its place gets the focus.
			if (/^\?\/(close|reopen)/.test(search)) (closed ?? box)?.focus();
			else if (/^\?\/(take|leave)/.test(search)) {
				decision?.querySelector<HTMLElement>('.holder button')?.focus();
			}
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

<div class="around">
	<section aria-labelledby="subject">
		<div class="talk">
			<h2 id="subject">{request.subject}</h2>
			<ol>
				{#each request.messages as message (message.id)}
					<li class:note={message.note}><MessageLine {message} now={data.now} /></li>
				{/each}
			</ol>
			{#if request.closed}
				{@const { at, solved, until } = request.closed}
				{@const ago = i18n.t.ago(at, data.now)}
				<ClosedRequest
					bind:this={closed}
					words={done === 'closed'
						? t.did.closed
						: solved
							? t.closed.solved(request.author, ago)
							: i18n.t.requests.closed.team(ago)}
					until={until && t.until(request.author, i18n.t.day(until, data.now))}
					action={action('reopen')}
					{send}
					just={done === 'closed'}
					may
				/>
			{:else}
				<div role="status">
					{#if done === 'sent' || done === 'noted' || done === 'reopened'}
						<p class="done"><IconDone size={20} aria-hidden="true" />{said}</p>
					{/if}
				</div>
				{#key request.id}
					<AnswerBox
						bind:this={box}
						action={action('say')}
						author={request.author}
						replies={data.replies}
						refused={latest ? undefined : refused}
						ondone={(came: RequestAnswer) => {
							latest = { on: request.id, answer: came };
						}}
					/>
				{/key}
			{/if}
		</div>

		<div class="decision" bind:this={decision}>
			<p class="state" style:color={look.color}>
				<Icon size={20} aria-hidden="true" />{t.states[request.state]}
			</p>
			{#if !request.closed}
				<div class="holder">
					<p>
						{#if !holder}
							{t.holder.nobody}
						{:else if holder.mine}
							{t.holder.mine}
						{:else}
							{t.holder.other(holder.username)}
						{/if}
					</p>
					{#if holder?.mine}
						<form method="POST" action={action('leave')} use:enhance={send}>
							<button class="text-link">{t.leave}</button>
						</form>
					{:else}
						<form method="POST" action={action('take')} use:enhance={send}>
							{#if holder}
								<input type="hidden" name="over" value="yes" />
								<button class="text-link">{t.over}</button>
							{:else}
								<button class="button quiet">{t.take}</button>
							{/if}
						</form>
					{/if}
				</div>
			{/if}
			<div class="topic">
				<label for="topic">{t.topic}</label>
				<ChoiceMenu
					id="topic"
					name="topic"
					value={request.topic}
					choices={TOPICS.map((one) => ({ value: one, label: i18n.t.contact.topics[one].name }))}
					save={t.save}
					action={action('topic')}
					{send}
				/>
			</div>
			{#if !request.closed}
				<form method="POST" action={action('close')} use:enhance={send}>
					<button class="button quiet">{t.close}</button>
				</form>
			{/if}
			<div role="status">
				{#if done === 'taken' || done === 'left' || done === 'moved'}
					<p class="done"><IconDone size={20} aria-hidden="true" />{said}</p>
				{/if}
			</div>
			{#if latest && refused}
				<p class="done wrong" role="alert">
					<IconAlert size={20} aria-hidden="true" />
					{refused.why === 'changed' ? t.changed : i18n.t.teamHalf.failed}
				</p>
			{/if}
		</div>
	</section>
</div>

<style>
	.around {
		min-width: 0;
		container-type: inline-size;
	}

	/* A decision card: what was said on the left, what to do on the right. */
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 260px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.talk {
		min-width: 0;
		padding: 28px 32px;
	}

	h2 {
		overflow-wrap: anywhere;
	}

	ol {
		margin-top: 8px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	/* A note has a border of its own. */
	li.note,
	li.note + li {
		border-top-color: transparent;
	}

	.decision {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 20px;
		padding: 32px 24px;
		border-left: 1px solid var(--divider);
	}

	.state {
		display: flex;
		align-items: center;
		gap: 8px;
		font-weight: 600;
	}

	.holder {
		display: flex;
		flex-direction: column;
		gap: 4px;
		overflow-wrap: anywhere;
	}

	/* Its words start where the others do. */
	.holder .text-link {
		margin-left: -4px;
	}

	.holder .button {
		margin-top: 8px;
	}

	.decision .button {
		width: 100%;
		min-height: 48px;
	}

	.topic {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.topic label {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.done {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.talk .done {
		margin-bottom: 12px;
	}

	.done > :global(svg) {
		margin-top: 2px;
		color: var(--success);
	}

	.wrong,
	.wrong > :global(svg) {
		color: var(--danger);
	}

	@container (max-width: 700px) {
		section {
			grid-template-columns: minmax(0, 1fr);
		}

		.talk {
			padding: 20px 16px;
		}

		.decision {
			gap: 16px;
			padding: 20px 16px;
			border-top: 1px solid var(--divider);
			border-left: 0;
		}
	}
</style>
