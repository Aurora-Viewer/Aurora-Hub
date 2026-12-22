<script lang="ts">
	import { resolve } from '$app/paths';
	import IconEmpty from '@tabler/icons-svelte/icons/message-2-plus';
	import IconLogin from '@tabler/icons-svelte/icons/login-2';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import { page } from '$app/state';
	import { boardAddress, signInAddress } from '#lib/address.ts';
	import { kindOf, MOST_ROWS, otherBoard, ROWS_PER_PAGE } from '#lib/board.ts';
	import PostLine from '#lib/components/PostLine.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const kind = $derived(kindOf(data.board));
	const toPost = $derived(
		data.person
			? resolve('/[page=soon]', { page: 'post' })
			: signInAddress(page.url.pathname + page.url.search)
	);
	const more = $derived(data.total > data.posts.length && data.search.rows < MOST_ROWS);
</script>

<svelte:head>
	<title>{i18n.t.header[data.board]} · {i18n.t.siteName}</title>
	<meta name="description" content={i18n.t.board.intro} />
</svelte:head>

<div class="heading">
	<h1>{i18n.t.board.title}</h1>
	<p>{i18n.t.board.intro}</p>
</div>

<div class="columns">
	<div class="list">
		<SearchBox board={data.board} search={data.search} />

		<section aria-labelledby="list-title">
			<h2 id="list-title" class="read-out">{i18n.t.header[data.board]}</h2>
			<p role="status" class="count" class:read-out={!data.search.text || data.total === 0}>
				{#if data.total === 0}
					{data.search.text ? i18n.t.board.emptySearch : i18n.t.board.empty}
				{:else if data.search.text}
					{i18n.t.board.matches(kind, data.total, data.search.text)}
				{/if}
			</p>

			{#if data.total === 0}
				<div class="empty">
					<span class="empty-icon"><IconEmpty size={26} aria-hidden="true" /></span>
					<div class="empty-text">
						<p class="empty-title" aria-hidden="true">
							{data.search.text ? i18n.t.board.emptySearch : i18n.t.board.empty}
						</p>
						<p>{i18n.t.board.emptyText[kind]}</p>
						<div class="empty-actions">
							<a class="button" href={toPost}>
								{#if data.person}
									<IconPlus size={20} aria-hidden="true" />{i18n.t.board.post}
								{:else}
									<IconLogin size={20} aria-hidden="true" />{i18n.t.board.signInToPost}
								{/if}
							</a>
							{#if data.notFixedYet > 0}
								<a class="text-link" href={boardAddress(data.board, { text: data.search.text })}>
									{i18n.t.board.seeNotFixedYet[kind](data.notFixedYet)}
								</a>
							{:else if data.inOtherBoard > 0}
								<a
									class="text-link"
									href={boardAddress(otherBoard(data.board), { text: data.search.text })}
								>
									{i18n.t.board.seeInOther[kind](data.inOtherBoard)}
								</a>
							{/if}
						</div>
					</div>
				</div>
			{:else}
				<ul>
					{#each data.posts as post (post.id)}
						<li><PostLine {post} /></li>
					{/each}
				</ul>
				{#if more}
					<a
						class="button quiet more"
						href={boardAddress(data.board, {
							...data.search,
							rows: data.search.rows + ROWS_PER_PAGE
						})}
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
					>
						{i18n.t.board.showMore}
					</a>
				{/if}
				{#if data.search.text}
					<p class="not-found">
						{i18n.t.board.notFound[kind]}
						<a class="text-link" href={toPost}>
							{data.person ? i18n.t.board.post : i18n.t.board.signInToPost}
						</a>
					</p>
				{/if}
			{/if}
		</section>
	</div>

	<aside aria-labelledby="how-title">
		<h2 id="how-title">{i18n.t.board.how.title}</h2>
		<ol>
			{#each i18n.t.board.how[kind] as step, index (index)}
				<li><span aria-hidden="true">{index + 1}</span>{step}</li>
			{/each}
		</ol>
	</aside>
</div>

<style>
	.heading {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 32px;
	}

	.heading p {
		color: var(--text-2);
	}

	.columns {
		display: flex;
		flex-direction: column;
		gap: 56px;
	}

	.list {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}

	.count {
		margin-bottom: 12px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	/* The rows' text lines up with the rest of the page: their padding goes outside. */
	ul {
		margin-inline: -16px;
	}

	li {
		position: relative;
	}

	li + li::before {
		content: '';
		position: absolute;
		inset: 0 16px auto;
		height: 1px;
		background: var(--divider);
	}

	.more {
		margin-top: 24px;
	}

	.not-found {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 10px;
		margin-top: 24px;
		color: var(--text-2);
	}

	.empty {
		display: flex;
		align-items: flex-start;
		gap: 20px;
		padding: 28px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.empty-icon {
		flex: none;
		width: 52px;
		height: 52px;
		display: grid;
		place-items: center;
		border-radius: var(--radius-card);
		background: var(--surface-2);
		color: var(--text-2);
	}

	.empty-text {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		color: var(--text-2);
	}

	.empty-title {
		color: var(--text);
		font-size: 22px;
		line-height: 30px;
		font-weight: 600;
	}

	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
		margin-top: 8px;
	}

	aside {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	aside h2 {
		font-size: 17px;
		line-height: 26px;
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	ol li {
		display: flex;
		gap: 14px;
	}

	ol li::before {
		content: none;
	}

	ol span {
		flex: none;
		width: 20px;
		color: var(--text-3);
		font-weight: 600;
	}

	@media (min-width: 1100px) {
		.columns {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 320px;
			gap: 48px;
			align-items: start;
		}

		aside {
			padding-top: 8px;
		}
	}

	@media (max-width: 700px) {
		.empty {
			flex-direction: column;
			padding: 24px;
		}
	}
</style>
