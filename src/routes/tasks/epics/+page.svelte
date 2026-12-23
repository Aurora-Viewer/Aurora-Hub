<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconEpic from '@tabler/icons-svelte/icons/stack-2';
	import type { SubmitFunction } from '$app/forms';
	import { epicsAddress } from '#lib/address.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { can } from '#lib/roles.ts';
	import AddLine from '../AddLine.svelte';
	import TeamTabs from '../TeamTabs.svelte';
	import type { PageProps } from './$types';
	import EpicLine from './EpicLine.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.epics);

	let failed = $state(false);
	// It opens the page of the new one.
	const send: SubmitFunction =
		() =>
		async ({ result, update }) => {
			failed = result.type === 'error';
			if (!failed) await update();
		};
</script>

<svelte:head>
	<title>{data.closed ? t.closedTitle : i18n.t.tasks.epics} · {i18n.t.siteName}</title>
</svelte:head>

<TeamTabs here="epics" />

{#if data.closed}
	<a class="text-link back" href={epicsAddress()}>
		<IconBack size={20} aria-hidden="true" />{t.open}
	</a>
{:else if can(data.person, 'epics')}
	<AddLine id="new-epic" label={t.add} example={t.example} button={t.send} {send} />
{/if}
{#if failed || form?.why}
	<p class="result wrong" role="alert">
		<IconAlert size={20} aria-hidden="true" />{failed ? i18n.t.teamHalf.failed : t.wrong.title}
	</p>
{/if}

{#if data.epics.length > 0}
	<h2 class:read-out={!data.closed}>{data.closed ? t.closedTitle : i18n.t.tasks.epics}</h2>
	<ul>
		{#each data.epics as epic (epic.id)}
			<li><EpicLine {epic} me={data.me} now={data.now} /></li>
		{/each}
	</ul>
{:else}
	<div class="none"><EmptyList icon={IconEpic} title={t.none} text={t.noneHint} /></div>
{/if}
{#if !data.closed && data.over > 0}
	<a class="text-link over" href={epicsAddress(true)}>{t.closed(data.over)}</a>
{/if}

<style>
	.back {
		margin-left: -2px;
	}

	h2 {
		margin-top: 8px;
		font-size: 22px;
		line-height: 30px;
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	ul {
		margin: 20px -16px 0;
	}

	li {
		position: relative;
	}

	li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--divider);
	}

	.none {
		margin-top: 24px;
	}

	.over {
		margin-top: 16px;
	}
</style>
