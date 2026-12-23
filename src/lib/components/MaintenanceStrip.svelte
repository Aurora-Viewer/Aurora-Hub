<script lang="ts">
	import IconMaintenance from '@tabler/icons-svelte/icons/tools';
	import { getI18n } from '#lib/i18n/context.ts';
	import Strip from './Strip.svelte';

	// The hub is read-only for residents (docs/SPEC.md, section 4). Everyone sees it: who cannot write
	// reads what they can do, the others read why no resident answers.
	interface Props {
		/** For whoever reads this. */
		readOnly: boolean;
	}
	let { readOnly }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.maintenance);
</script>

<Strip title={t.title} icon={IconMaintenance} words={readOnly ? t.strip : t.forResidents} />
