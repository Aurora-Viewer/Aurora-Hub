<script lang="ts">
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import { resolve } from '$app/paths';
	import { getI18n } from '#lib/i18n/context.ts';

	const i18n = getI18n();
	const t = $derived(i18n.t.profile.goodbye);
</script>

<svelte:head>
	<title>{t.title} · {i18n.t.siteName}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div>
	<IconDone size={48} aria-hidden="true" />
	<h1>{t.title}</h1>
	<p>{t.text}</p>
	<a class="text-link" href={resolve('/[board=board]', { board: 'problems' })}>
		{i18n.t.soon.back}
	</a>
</div>

<style>
	div {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
	}

	div > :global(svg) {
		color: var(--success);
	}

	p {
		max-width: 720px;
		color: var(--text-2);
	}
</style>
