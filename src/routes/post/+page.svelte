<script lang="ts">
	import { untrack } from 'svelte';
	import { afterNavigate, beforeNavigate, snapshot } from '$app/navigation';
	import NotYet from '#lib/components/NotYet.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PostDraft } from '#lib/writing/box.ts';
	import type { PageProps } from './$types';
	import DetailsStep from './DetailsStep.svelte';
	import type { Step } from './draft.ts';
	import NameStep from './NameStep.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.posting);
	/** What was refused because they cannot write any more stays there. */
	const readOnly = $derived(data.readOnly && !form?.stopped);
	/** Nothing can be written: the steps stay out of sight. */
	const closed = $derived(readOnly || data.hold.full);

	let nameStep: Step & { read: () => void };
	let detailsStep: Step & { open: (text: string) => void };
	let sent = $state(false);
	// Both steps stay on the page, so what is written in one is still there after the other.
	const empty: PostDraft = { body: '', steps: '', viewer: '', why: '', pictures: 0 };
	const start = untrack((): PostDraft => ({ ...empty, ...data.failed }));
	let draft = $state<PostDraft>({ ...start });

	let seen = untrack(() => data.step);
	afterNavigate(({ type, from }) => {
		if (from?.route.id !== '/post') return;
		// Back and Forward change what is typed; a title being typed does not come back from here.
		if (type !== 'goto') nameStep.read();
		// Another step is another page, for who does not see it.
		if (data.step === seen) return;
		seen = data.step;
		(seen === 2 ? detailsStep : nameStep).focus();
	});

	// What was typed comes back after a reload, without the pictures.
	snapshot<PostDraft>({
		id: 'draft',
		capture: () => $state.snapshot(draft),
		restore: (kept) => {
			draft = { ...kept, pictures: 0 };
			detailsStep.open(kept.body);
		}
	});
	beforeNavigate(({ cancel, to, type }) => {
		if (sent || to?.route.id === '/post') return;
		const { pictures, ...texts } = draft;
		const same = (Object.keys(texts) as (keyof typeof texts)[]).every(
			(one) => texts[one].trim() === start[one].trim()
		);
		if (pictures === 0 && same) return;
		// When the whole page closes, the browser asks by itself.
		if (type === 'leave' || !confirm(t.leave)) cancel();
	});
</script>

<svelte:head>
	<title>{t.kinds[data.posting.kind]} · {i18n.t.siteName}</title>
</svelte:head>

{#if readOnly}
	<NotYet title={i18n.t.maintenance.noPosts} />
{:else if data.hold.full}
	<h1>{t.full.title}</h1>
	<p class="full">{t.full.text}</p>
{/if}
<div class="progress" hidden={closed}>
	<p>{t.step(data.step)}</p>
	<span class="bar" aria-hidden="true"><span class:whole={data.step === 2}></span></span>
</div>

<div hidden={data.step === 2 || closed}><NameStep bind:this={nameStep} {data} /></div>
<div hidden={data.step === 1 || closed}>
	<DetailsStep
		bind:this={detailsStep}
		bind:draft
		posting={data.posting}
		{form}
		held={data.hold.held}
		onsent={() => {
			sent = true;
		}}
	/>
</div>

<style>
	.full {
		max-width: 720px;
		margin-top: 12px;
		color: var(--text-2);
	}

	.progress:not([hidden]) {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-bottom: 40px;
	}

	.progress p {
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.bar,
	.bar span {
		display: block;
		height: 6px;
		border-radius: var(--radius);
	}

	.bar {
		background: var(--surface-2);
	}

	.bar span {
		width: 50%;
		background: var(--violet);
		transition: width 0.24s;
	}

	.bar .whole {
		width: 100%;
	}
</style>
