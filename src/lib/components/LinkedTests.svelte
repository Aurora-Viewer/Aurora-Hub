<script lang="ts">
	import { testAddress } from '#lib/address.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { TestRow } from '#lib/tests.ts';
	import TestCounts from './TestCounts.svelte';

	// The tests of a task or of a post, for the team: the server sends them to nobody else.
	interface Props {
		tests: TestRow[];
		/** One fact among others: .fact in app.css. */
		fact?: boolean;
	}
	let { tests, fact = false }: Props = $props();
	const i18n = getI18n();
</script>

<section class={fact ? 'fact' : 'alone'} aria-labelledby="its-tests">
	<h3 id="its-tests">{i18n.t.tests.of}</h3>
	<ul>
		{#each tests as test (test.id)}
			<li>
				<a href={testAddress(test.id)}>{test.title}</a>
				<TestCounts {test} />
			</li>
		{/each}
	</ul>
</section>

<style>
	.alone {
		padding-top: 12px;
		border-top: 1px solid var(--divider);
		font-size: 15px;
		line-height: 22px;
	}

	h3 {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.fact h3 {
		color: inherit;
		font-weight: 400;
	}

	section > ul {
		display: grid;
		gap: 10px;
	}

	.alone > ul {
		margin-top: 8px;
	}

	a {
		color: var(--text);
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
