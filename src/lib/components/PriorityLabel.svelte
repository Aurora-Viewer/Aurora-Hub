<script lang="ts">
	import IconUrgent from '@tabler/icons-svelte/icons/chevrons-up';
	import IconHigh from '@tabler/icons-svelte/icons/chevron-up';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Priority } from '#lib/tasks.ts';

	// How much a task matters, where it is one of many: only what is above the rest is said.
	let { priority }: { priority: Priority | null } = $props();
	const i18n = getI18n();
</script>

{#if priority === 'urgent' || priority === 'high'}
	{@const Icon = priority === 'urgent' ? IconUrgent : IconHigh}
	<span class={priority}>
		<Icon size={16} aria-hidden="true" />{i18n.t.tasks.priorities[priority]}
	</span>
{/if}

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-weight: 600;
		white-space: nowrap;
	}

	.urgent {
		color: var(--danger);
	}

	.high {
		color: var(--warn);
	}
</style>
