<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconGitHub from '@tabler/icons-svelte/icons/brand-github';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { pullsAddress } from '#lib/address.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { PULL_LOOKS } from '#lib/components/looks.ts';
	import PullCard from '#lib/components/PullCard.svelte';
	import PullLines from '#lib/components/PullLines.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LONGEST_REQUEST, mayAsk, type AskAnswer, type PullStep } from '#lib/pulls.ts';
	import { tellRead } from '#lib/read.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.pulls);
	const pull = $derived(data.pull);
	const look = $derived(pull && PULL_LOOKS[pull.step]);

	/** GitHub is where they do something about it. */
	const THERE: PullStep[] = ['unchanged', 'checks', 'conflict', 'description', 'draft'];
	const isThere = $derived(!!pull && THERE.includes(pull.step));

	// What the last button did. Without JavaScript, it comes with the page.
	let latest = $state<AskAnswer | { why: 'failed' }>();
	const answer = $derived(latest ?? form ?? undefined);
	const why = $derived(answer && 'why' in answer ? answer.why : undefined);
	const said = $derived(answer && 'did' in answer ? t.did[answer.did] : undefined);
	const wrong = $derived.by(() => {
		if (why === 'changed') return t.changed;
		if (why === 'read-only') return i18n.t.maintenance.strip;
		return why === 'failed' ? i18n.t.teamHalf.failed : undefined;
	});
	let heading = $state<HTMLElement>();
	let busy = $state(false);

	const send: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'redirect') await update();
			else {
				latest =
					result.type === 'success' || result.type === 'failure'
						? (result.data as AskAnswer)
						: { why: 'failed' };
				if (!('why' in latest) || latest.why === 'changed') {
					await refreshAll();
					await tick();
					heading?.focus();
				}
			}
			busy = false;
		};
	};

	const now = $derived(data.now);
	// Its news is read once the page is there: pointing at a link already asks for the page.
	let told: Date | undefined;
	$effect(() => {
		const news = data.bell?.rows.some((row) => row.kind === 'pull' && row.unread);
		if (!news || told === now) return;
		told = now;
		void tellRead({ pulls: true, at: now });
	});
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
</svelte:head>

<div class="heading">
	<h1>{t.title}</h1>
	<p>{t.as(data.login)}</p>
</div>
<div class="said">
	<p role="status">
		{#if said}<IconDone size={20} aria-hidden="true" />{said}{/if}
	</p>
	{#if wrong}
		<p class="wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</div>

{#if pull && look}
	{@const Icon = look.icon}
	<PullCard {pull} words={pull.words} {now} bind:heading>
		{#snippet facts()}
			<a href={pull.address} target="_blank" rel="external noopener">#{pull.number}</a>
			{#each pull.labels as label (label)}<span>{label}</span>{/each}
		{/snippet}

		<p class="step" style:color={look.color}>
			<Icon size={20} aria-hidden="true" />{t.steps[pull.step]}
		</p>
		<p class="next">{t.next(pull)}</p>
		{#if pull.step === 'waiting' && pull.asked}
			<p class="hint">{t.asked(i18n.t.ago(pull.asked.at, now))}</p>
			{#if pull.asked.message}<p class="message">{pull.asked.message}</p>{/if}
			<form method="POST" action="?/cancel&pr={pull.number}" use:enhance={send}>
				<input type="hidden" name="number" value={pull.number} />
				<button class="button quiet" aria-disabled={busy}>{t.cancel}</button>
			</form>
		{:else if mayAsk(pull.step) && !data.readOnly}
			<form method="POST" action="?/ask&pr={pull.number}" use:enhance={send}>
				<input type="hidden" name="number" value={pull.number} />
				<label for="ask-text">{t.message}</label>
				<textarea
					id="ask-text"
					class="words"
					name="text"
					rows="3"
					maxlength={LONGEST_REQUEST}
					aria-describedby="ask-hint"></textarea>
				<p class="hint" id="ask-hint">{t.messageHint}</p>
				<button class="button" aria-disabled={busy}>
					{pull.step === 'ready' ? t.ask : t.askAgain}
				</button>
			</form>
		{/if}
		<a
			class={isThere ? 'button' : 'text-link'}
			href={pull.address}
			target="_blank"
			rel="external noopener"
		>
			<IconGitHub size={20} aria-hidden="true" />{t.open}
		</a>
	</PullCard>
{:else}
	<EmptyList icon={PULL_LOOKS.ready.icon} title={t.none} text={t.noneHint} />
{/if}

<PullLines
	title={t.also}
	pulls={data.others.filter(({ state }) => state === 'open')}
	address={pullsAddress}
/>
<PullLines
	title={t.lately}
	pulls={data.others.filter(({ state }) => state !== 'open')}
	address={pullsAddress}
/>

<style>
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 16px;
	}

	.heading p {
		color: var(--text-2);
	}

	.said {
		min-height: 24px;
		margin-block: 16px;
	}

	.said p {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.said p > :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--success);
	}

	.said .wrong,
	.said .wrong > :global(svg) {
		color: var(--danger);
	}

	.step {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 17px;
		line-height: 24px;
		font-weight: 600;
	}

	.next {
		font-size: 16px;
		line-height: 24px;
	}

	.message {
		padding-left: 12px;
		border-left: 2px solid var(--border);
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 12px;
	}

	label {
		font-weight: 600;
	}

	.hint {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.button {
		min-height: 52px;
		margin-top: 8px;
	}

	.text-link {
		align-self: flex-start;
	}
</style>
