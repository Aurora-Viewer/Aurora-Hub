<script lang="ts">
	import { resolve } from '$app/paths';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const i18n = getI18n();
	const title = $derived(i18n.t.soon.titles[params.page]);
</script>

<svelte:head>
	<title>{title} · {i18n.t.siteName}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<h1>{title}</h1>
<p>{i18n.t.soon.text}</p>
<a class="text-link" href={resolve('/[board=board]', { board: 'problems' })}>{i18n.t.soon.back}</a>

<style>
	p {
		margin: 8px 0 16px;
		color: var(--text-2);
	}
</style>
