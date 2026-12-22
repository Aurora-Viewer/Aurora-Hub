<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getI18n } from '#lib/i18n/context.ts';

	const i18n = getI18n();
	const missing = $derived(page.status === 404);
	const title = $derived(missing ? i18n.t.error.notFoundTitle : i18n.t.error.title);
</script>

<svelte:head>
	<title>{title} · {i18n.t.siteName}</title>
</svelte:head>

<h1>{title}</h1>
<p>{missing ? i18n.t.error.notFoundText : i18n.t.error.text}</p>
<a class="text-link" href={resolve('/[board=board]', { board: 'problems' })}>{i18n.t.error.back}</a>

<style>
	p {
		margin: 8px 0 16px;
		color: var(--text-2);
	}
</style>
