<script lang="ts">
	import IconBack from '@tabler/icons-svelte/icons/arrow-left';
	import IconInbox from '@tabler/icons-svelte/icons/inbox';
	import IconNothing from '@tabler/icons-svelte/icons/mail-search';
	import { page } from '$app/state';
	import { inboxAddress, repliesAddress } from '#lib/address.ts';
	import { MOST_ROWS, ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import ListAndOne from '#lib/components/ListAndOne.svelte';
	import RequestLine from '#lib/components/RequestLine.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { readShown, SHOWN } from '#lib/requests.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.inbox);
	const search = $derived(data.search);
	const id = $derived(page.route.id === '/inbox/[id=number]' ? Number(page.params.id) : undefined);
	const waiting = $derived(data.waiting.inbox ?? 0);
</script>

<div class="heading" class:open={id}>
	<h1>
		{#if id}
			<a href={inboxAddress(search)}>
				<IconBack size={20} aria-hidden="true" />{i18n.t.teamPages.inbox}
			</a>
		{:else}
			{i18n.t.teamPages.inbox}
		{/if}
	</h1>
	{#if waiting > 0}<p>{t.waiting(waiting)}</p>{/if}
	{#if !id}<a class="text-link" href={repliesAddress()}>{i18n.t.savedReplies.title}</a>{/if}
</div>

<ListAndOne open={id !== undefined}>
	{#snippet list()}
		<div class="search">
			<SearchBox
				search={{ text: search.text, choice: search.show }}
				label={t.search}
				example={t.example}
				hint={t.hint}
				menu={{
					name: 'show',
					label: t.show,
					choices: SHOWN.map((one) => ({ value: one, label: t.shown[one] }))
				}}
				address={(text: string, show: string) => inboxAddress({ text, show: readShown(show) }, id)}
			/>
		</div>
		<h2 class="read-out">{t.list}</h2>
		{#if data.requests.length > 0}
			<ul>
				{#each data.requests as request (request.id)}
					<li>
						<RequestLine
							{request}
							address={inboxAddress(search, request.id)}
							here={request.id === id}
							states={t.states}
							now={data.now}
						/>
					</li>
				{/each}
			</ul>
			{#if data.more && search.rows < MOST_ROWS}
				<a
					class="button quiet"
					href={inboxAddress({ ...search, rows: search.rows + ROWS_PER_PAGE }, id)}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					{i18n.t.board.showMore}
				</a>
			{/if}
		{:else if search.text}
			<EmptyList icon={IconNothing} title={t.notFound} text={t.notFoundHint} />
		{:else}
			<EmptyList icon={IconInbox} title={t.none[search.show]} text={t.noneHint[search.show]} />
		{/if}
	{/snippet}
	{@render children()}
</ListAndOne>

<style>
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 16px;
		margin-bottom: 24px;
	}

	.heading p {
		color: var(--text-2);
	}

	.heading .text-link {
		margin-left: auto;
	}

	h1 a {
		color: inherit;
	}

	h1 a > :global(svg) {
		display: none;
	}

	.search {
		margin-bottom: 16px;
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	ul {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-inline: -16px;
	}

	.button {
		margin-top: 24px;
	}

	/* The list left its place to the one that is open: the title leads back to it. */
	@media (max-width: 1000px) {
		.open {
			margin-bottom: 8px;
		}

		.open p {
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
		.heading .text-link {
			margin-left: 0;
		}
	}
</style>
