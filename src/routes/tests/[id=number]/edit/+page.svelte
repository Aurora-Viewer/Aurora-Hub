<script lang="ts">
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import { testAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import TestForm from '../../TestForm.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);
</script>

<svelte:head>
	<title>{t.form.change} · {i18n.t.siteName}</title>
</svelte:head>

<a class="text-link back" href={testAddress(data.id)}>
	<IconBack size={20} aria-hidden="true" /><span>{data.title}</span>
</a>
<h1>{t.form.change}</h1>

<TestForm
	start={data.draft}
	askable={data.askable}
	mayLink={data.mayLink}
	version={data.version}
	answer={form ?? undefined}
	cancel={testAddress(data.id)}
/>

<style>
	.back {
		max-width: 100%;
		margin-left: -2px;
	}

	.back span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
