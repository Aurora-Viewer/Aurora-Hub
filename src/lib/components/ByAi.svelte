<script lang="ts">
	import IconSparkles from '@tabler/icons-svelte/icons/sparkles';
	import { getI18n } from '#lib/i18n/context.ts';

	// On everything the AI says: a person decides.
	let { says }: { says?: string } = $props();
	const i18n = getI18n();
</script>

<span><IconSparkles size={16} aria-hidden="true" />{says ?? i18n.t.posting.byAi}</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--violet-text);
	}
</style>
