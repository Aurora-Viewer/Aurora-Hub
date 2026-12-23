<script lang="ts">
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import { blogAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import PublishStep from './PublishStep.svelte';
	import WriteStep from './WriteStep.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	/** Each time what one had typed gives way to what someone else saved. */
	let round = $state(0);
</script>

<svelte:head>
	<title>{data.post.title || t.untitled} · {i18n.t.siteName}</title>
</svelte:head>

<!-- What is written is saved before one leaves: a page read before that would be an old one. -->
<div data-sveltekit-preload-data="false">
	<a class="text-link back" href={blogAddress()}>
		<IconBack size={20} aria-hidden="true" />{t.all}
	</a>
	<h1 class="read-out">{data.post.title || t.untitled}</h1>
	{#if data.write}
		{#key `${String(data.post.id)} ${data.write.text.language}`}
			<WriteStep post={data.post} write={data.write} refused={form ?? undefined} />
		{/key}
	{:else if data.publish}
		{#key `${String(data.post.id)} ${String(round)}`}
			<PublishStep
				post={data.post}
				publish={data.publish}
				came={form ?? undefined}
				again={() => round++}
			/>
		{/key}
	{/if}
</div>

<style>
	.back {
		margin-top: -16px;
		margin-bottom: 8px;
	}
</style>
