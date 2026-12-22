<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getI18n } from '#lib/i18n/context.ts';

	const i18n = getI18n();
	const words = $derived.by(() => {
		const { error } = i18n.t;
		if (page.status === 404) return { title: error.notFoundTitle, text: error.notFoundText };
		if (page.status === 403) return { title: error.notYoursTitle, text: error.notYoursText };
		return error;
	});
</script>

<svelte:head>
	<title>{words.title} · {i18n.t.siteName}</title>
</svelte:head>

<h1>{words.title}</h1>
<p>{words.text}</p>
<a class="text-link" href={resolve('/[board=board]', { board: 'problems' })}>{i18n.t.error.back}</a>

<style>
	p {
		margin: 8px 0 16px;
		color: var(--text-2);
	}
</style>
