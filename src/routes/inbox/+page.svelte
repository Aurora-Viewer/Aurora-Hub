<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';

	// The list alone: the page around it has it.
	const i18n = getI18n();
</script>

<svelte:head>
	<title>{i18n.t.teamPages.inbox} · {i18n.t.siteName}</title>
</svelte:head>
