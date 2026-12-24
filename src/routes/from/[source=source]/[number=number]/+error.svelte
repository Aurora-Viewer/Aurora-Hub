<script lang="ts">
	import { page } from '$app/state';
	import { boardAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// An address of a board before the hub that leads nowhere: it says so, and where to look.
	const i18n = getI18n();
	const t = $derived(i18n.t.importing);
	const { source, number } = $derived(page.params);
	const isLost = $derived(page.status === 404 && source && number);
	const title = $derived(
		source && isLost ? t.lost(`${t.sources[source]} #${String(number)}`) : i18n.t.error.title
	);
</script>

<svelte:head>
	<title>{title} · {i18n.t.siteName}</title>
</svelte:head>

<h1>{title}</h1>
<p>{isLost ? t.lostText : i18n.t.error.text}</p>
<a class="text-link" href={boardAddress('ideas', {})}>{t.ideas}</a>
<a class="text-link" href={boardAddress('problems', {})}>{t.problems}</a>

<style>
	p {
		max-width: 720px;
		margin: 8px 0 16px;
		color: var(--text-2);
	}

	a + a {
		margin-left: 20px;
	}
</style>
