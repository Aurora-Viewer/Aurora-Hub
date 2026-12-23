<script lang="ts">
	import IconBackups from '@tabler/icons-svelte/icons/database-exclamation';
	import type { Backups } from '#lib/backups.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import Strip from './Strip.svelte';

	// The backups worked, and do not any more (docs/SPEC.md, section 7.11). For the founders, on every
	// page: a backup that stops makes no noise, and is missed on the worst day.
	interface Props {
		backups: Backups;
		now: Date;
	}
	let { backups, now }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings.backups);
</script>

{#if backups.is === 'stuck' || backups.is === 'stopped'}
	<Strip
		title={t.title}
		icon={IconBackups}
		words={t.strip[backups.is](i18n.t.ago(backups.last, now))}
	/>
{/if}
