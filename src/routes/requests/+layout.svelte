<script lang="ts">
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconNew from '@tabler/icons-svelte/icons/pencil-plus';
	import IconNone from '@tabler/icons-svelte/icons/mail';
	import { page } from '$app/state';
	import { contactAddress, requestsAddress } from '#lib/address.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import ListAndOne from '#lib/components/ListAndOne.svelte';
	import RequestLine from '#lib/components/RequestLine.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.requests);
	const open = $derived(page.route.id === '/requests/[id=number]');
	const here = $derived(Number(page.params.id));
</script>

<div class="heading" class:open>
	<h1>
		{#if open}
			<a href={requestsAddress()}><IconBack size={20} aria-hidden="true" />{t.title}</a>
		{:else}
			{t.title}
		{/if}
	</h1>
	<p>{t.intro}</p>
	{#if data.requests.length > 0 && !data.noRequests}
		<a class="button quiet" href={contactAddress()}>
			<IconNew size={20} aria-hidden="true" />{t.new}
		</a>
	{/if}
</div>

<ListAndOne {open}>
	{#snippet list()}
		{#if data.requests.length > 0}
			<ul>
				{#each data.requests as request (request.id)}
					<li>
						<RequestLine
							{request}
							address={requestsAddress(request.id)}
							here={open && request.id === here}
							states={t.states}
							now={data.now}
						/>
					</li>
				{/each}
			</ul>
		{:else}
			<EmptyList icon={IconNone} title={t.none} text={data.noRequests ? undefined : t.noneHint}>
				{#if !data.noRequests}
					<a class="button" href={contactAddress()}>{i18n.t.contact.title}</a>
				{/if}
			</EmptyList>
		{/if}
	{/snippet}
	{@render children()}
</ListAndOne>

<style>
	.heading {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 4px 24px;
		margin-bottom: 24px;
	}

	.heading p {
		grid-column: 1;
		color: var(--text-2);
	}

	.heading .button {
		grid-area: 1 / 2 / span 2;
	}

	h1 a {
		color: inherit;
	}

	h1 a > :global(svg) {
		display: none;
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	ul {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-inline: -16px;
	}

	/* The list left its place to the one that is open: the title leads back to it. */
	@media (max-width: 1000px) {
		.open {
			margin-bottom: 8px;
		}

		.open :is(p, .button) {
			display: none;
		}

		.open h1 {
			font-size: 17px;
			line-height: 26px;
			font-weight: 600;
			letter-spacing: 0;
		}

		.open h1 a {
			display: inline-flex;
			align-items: center;
			gap: 8px;
			min-height: 44px;
			color: var(--teal);
		}

		.open h1 a > :global(svg) {
			display: block;
		}
	}

	@media (max-width: 700px) {
		.heading:not(.open) {
			grid-template-columns: minmax(0, 1fr);
		}

		.heading .button {
			grid-area: auto;
			margin-top: 12px;
		}
	}
</style>
