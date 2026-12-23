<script lang="ts">
	import { CRASH_LOOKS } from '#lib/components/looks.ts';
	import type { CrashState } from '#lib/crashes.ts';
	import { getI18n } from '#lib/i18n/context.ts';

	// Where a group stands, in coloured words.
	let { state }: { state: CrashState } = $props();
	const i18n = getI18n();
	const { icon: Icon, color } = $derived(CRASH_LOOKS[state.is]);
	const words = $derived.by(() => {
		const { states } = i18n.t.crashes;
		return 'version' in state ? states[state.is](state.version) : states[state.is];
	});
</script>

<span style:color><Icon size={16} aria-hidden="true" />{words}</span>

<style>
	span {
		display: inline-flex;
		align-items: flex-start;
		gap: 6px;
		font-weight: 600;
	}

	/* In the middle of the first line, when there are two. */
	span > :global(svg) {
		margin-top: calc((1lh - 16px) / 2);
	}
</style>
