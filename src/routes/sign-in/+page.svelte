<script lang="ts">
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import AskCode from './AskCode.svelte';
	import AskName from './AskName.svelte';
	import HowItWorks from './HowItWorks.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();

	// What each button of the page adds to its address, to come back to the same place.
	const rest = $derived(
		(data.to === '/' ? '' : `&to=${encodeURIComponent(data.to)}`) + (data.vote ? '&why=vote' : '')
	);
	let changed = $state(false);
</script>

<svelte:head>
	<title>{i18n.t.header.signIn} · {i18n.t.siteName}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="columns">
	<section aria-labelledby="sign-in-title">
		{#if data.sent}
			<AskCode sent={data.sent} {form} {rest} onchange={() => (changed = true)} />
		{:else}
			<AskName {form} {rest} to={data.to} vote={data.vote} focus={changed} />
		{/if}
	</section>
	<HowItWorks step={data.sent ? 2 : 1} />
</div>

<style>
	.columns {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 48px 72px;
	}

	section {
		flex: 1 1 400px;
		min-width: 0;
	}

	/* What the two steps share. */
	section :global {
		.step {
			margin-bottom: 8px;
			color: var(--text-3);
			font-size: 14px;
			line-height: 20px;
			font-weight: 600;
		}

		.intro {
			margin-top: 8px;
			color: var(--text-2);
		}

		.field {
			display: flex;
			flex-direction: column;
			gap: 8px;
			margin-top: 32px;
		}

		.field > label {
			font-size: 15px;
			line-height: 22px;
			font-weight: 600;
		}

		.wrong {
			display: flex;
			align-items: flex-start;
			gap: 8px;
			color: var(--danger);
			font-size: 15px;
			line-height: 22px;
			font-weight: 600;
		}

		.wide {
			width: 100%;
			min-height: 56px;
			margin-top: 24px;
			font-variant-numeric: tabular-nums;
		}

		.wide:disabled {
			background: var(--surface-2);
			color: var(--text-3);
			cursor: default;
		}

		.spin {
			animation: spin 0.9s linear infinite;
		}

		.plain {
			display: inline-flex;
			align-items: center;
			gap: 6px;
			min-height: 44px;
			padding: 0 4px;
			border: 0;
			background: transparent;
			color: var(--teal);
			font-size: 16px;
			font-weight: 600;
			cursor: pointer;
		}

		.plain:hover {
			text-decoration: underline;
			text-underline-offset: 3px;
		}
	}

	@keyframes -global-spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
