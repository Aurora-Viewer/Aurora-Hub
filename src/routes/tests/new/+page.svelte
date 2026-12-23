<script lang="ts">
	import { untrack } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { goto } from '$app/navigation';
	import { newTestAddress, testsAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { MOST_STEPS, type TestStep } from '#lib/tests.ts';
	import type { PageProps } from './$types';
	import TestForm from '../TestForm.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);
	const from = $derived(typeof data.merged === 'object' ? data.merged : undefined);
	const why = $derived(typeof data.merged === 'string' ? data.merged : undefined);

	let pull = $state(untrack(() => data.asked));
	let reading = $state(false);
	let box: { fill: (title: string, steps: TestStep[]) => void };

	/** Only the title and the steps change: the rest may be written already. */
	async function read(event: SubmitEvent) {
		event.preventDefault();
		if (reading || !pull.trim()) return;
		reading = true;
		const address = newTestAddress({ ...data.about, pull: pull.trim() });
		await goto(address, { replace: true, reset: false, refreshAll: true });
		if (from) box.fill(from.title, from.steps);
		reading = false;
	}
</script>

<svelte:head>
	<title>{t.add} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={testsAddress()}>
	<IconBack size={20} aria-hidden="true" />{i18n.t.teamPages.tests}
</a>
<h1>{t.add}</h1>

{#if data.connected}
	<form class="from" method="GET" onsubmit={read}>
		{#if data.about.task}<input type="hidden" name="task" value={data.about.task} />{/if}
		{#if data.about.post}<input type="hidden" name="post" value={data.about.post} />{/if}
		<label for="from-pull">{t.form.from.label}</label>
		<div class="line">
			<input
				class="words"
				id="from-pull"
				name="pull"
				autocomplete="off"
				placeholder={t.form.from.example}
				aria-invalid={!!why}
				aria-describedby="from-hint"
				bind:value={pull}
			/>
			<button class="button quiet" aria-disabled={reading}>
				{reading ? t.form.from.reading : t.form.from.send}
			</button>
		</div>
		<div id="from-hint" role="status">
			{#if why && !reading}
				<p class="wrong"><IconAlert size={20} aria-hidden="true" />{t.form.from[why]}</p>
			{:else if from && !reading}
				<p class="read">
					<IconDone size={20} aria-hidden="true" />
					<span>
						{from.steps.length > 0 ? t.form.from.filled(from.steps.length) : t.form.from.noSteps}
						{#if from.cut}{t.form.from.cut(MOST_STEPS)}{/if}
					</span>
				</p>
			{:else}
				<p>{t.form.from.hint}</p>
			{/if}
		</div>
	</form>
{/if}

<TestForm
	bind:this={box}
	start={data.draft}
	askable={data.askable}
	mayLink={data.mayLink}
	pull={from?.number}
	answer={form ?? undefined}
	cancel={testsAddress()}
/>

<style>
	.back {
		margin-left: -2px;
	}

	.from {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 24px;
	}

	label {
		font-weight: 600;
	}

	.line {
		display: flex;
		gap: 12px;
	}

	.line .words {
		max-width: 460px;
	}

	.line .button {
		flex: none;
		min-height: 50px;
		font-size: 16px;
	}

	.from p {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.from .read {
		color: var(--text-2);
	}

	.read > :global(svg) {
		color: var(--success);
	}

	.from .wrong {
		color: var(--danger);
		font-weight: 600;
	}
</style>
