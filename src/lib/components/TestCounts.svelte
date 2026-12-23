<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';
	import { VERDICTS, type TestRow } from '#lib/tests.ts';
	import { NO_VERDICT, VERDICT_LOOKS } from './looks.ts';

	// What came of a test, in a few words: "3 passed, 1 failed, 2 to go".
	let { test }: { test: TestRow } = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);
	const counts = $derived(
		[
			...VERDICTS.map((one) => ({ is: one, many: test[one], ...VERDICT_LOOKS[one] })),
			// Nobody is asked any more once it is closed.
			{ is: 'left' as const, many: test.closedAt ? 0 : test.left, ...NO_VERDICT }
		].filter(({ many }) => many > 0)
	);
</script>

{#if counts.length > 0}
	<ul>
		{#each counts as { is, many, icon: Icon, color } (is)}
			<li class={is} style:--look={color}>
				<Icon size={18} aria-hidden="true" />{t[is](many)}
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
	}

	li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		white-space: nowrap;
	}

	li > :global(svg) {
		color: var(--look);
	}

	/* The one that needs a look. */
	.failed {
		color: var(--danger);
		font-weight: 600;
	}
</style>
