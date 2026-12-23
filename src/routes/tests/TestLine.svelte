<script lang="ts">
	import { testAddress } from '#lib/address.ts';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import TestCounts from '#lib/components/TestCounts.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { isLate, type TestRow } from '#lib/tests.ts';

	// One test in the list: what it is about, and what came of it. In what waits for whoever looks, the
	// day stands there instead: the answers of the others are on its page.
	interface Props {
		test: TestRow;
		waits: boolean;
		/** What comes after the heading over the list. */
		level: 'h2' | 'h3';
		now: Date;
	}
	let { test, waits, level, now }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests);
	const late = $derived(!test.closedAt && isLate(test.due, now));
	const due = $derived.by(() => {
		if (!test.due || test.closedAt) return undefined;
		return t[late ? 'late' : 'due'](i18n.t.day(new Date(test.due), now));
	});
</script>

<article aria-labelledby="test-{test.id}">
	<div class="what">
		<!-- The link covers the whole row. -->
		<svelte:element this={level} class="title" id="test-{test.id}">
			<a href={testAddress(test.id)}>{test.title}</a>
		</svelte:element>
		<MetaLine>
			{#if test.closedAt}<span>{t.closedOn(i18n.t.day(test.closedAt, now))}</span>{/if}
			{#if due && !waits}<span class:late>{due}</span>{/if}
			{#if test.build}<span>{test.build}</span>{/if}
			<span>{t.wrote(test.author ?? i18n.t.comments.deleted)}</span>
		</MetaLine>
	</div>
	{#if !waits}
		<TestCounts {test} />
	{:else if due}
		<p class="due" class:late>{due}</p>
	{/if}
</article>

<style>
	article {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px 32px;
		padding: 16px;
		border-radius: var(--radius-card);
		transition: background-color 0.12s;
	}

	article:hover {
		background: var(--surface);
	}

	.what {
		min-width: 0;
	}

	.title {
		font-size: 17px;
		line-height: 24px;
		overflow-wrap: anywhere;
	}

	.title a {
		color: var(--text);
	}

	.title a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius-card);
	}

	article:hover .title a {
		text-decoration: underline;
	}

	.title a:focus-visible {
		outline: none;
	}

	.title a:focus-visible::after {
		outline: 3px solid var(--focus);
		outline-offset: -3px;
	}

	.due {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.late {
		color: var(--warn);
	}

	@media (max-width: 700px) {
		article {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
