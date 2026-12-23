<script lang="ts">
	import IconEmpty from '@tabler/icons-svelte/icons/message-2-plus';
	import IconLogin from '@tabler/icons-svelte/icons/login-2';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import { boardAddress, postingAddress, signInToPost } from '#lib/address.ts';
	import { kindOf, MOST_ROWS, otherBoard, ROWS_PER_PAGE, SORTS, type Sort } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import PostList from '#lib/components/PostList.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = getI18n();
	const kind = $derived(kindOf(data.board));
	// What they searched is already the beginning of a title.
	const toPost = $derived(
		(data.person ? postingAddress : signInToPost)({ kind, title: data.search.text })
	);
	const address = (text: string, sort: string) =>
		boardAddress(data.board, { text, sort: sort as Sort });
	/** "#14", and nothing here has it: there is nothing to post either. */
	const isNumber = $derived(/^#\d+$/.test(data.search.text) && data.notFixedYet === 0);
	const isNear = $derived(!isNumber && data.closest.length > 0);
	const nothing = $derived.by(() => {
		if (isNumber) return i18n.t.board.noNumber[kind];
		if (isNear) return i18n.t.board.closest.none;
		return i18n.t.board[data.asked ? 'emptySearch' : 'empty'];
	});
	const hint = $derived.by(() => {
		if (isNear) return i18n.t.board.closest.text[kind];
		return data.readOnly || isNumber ? undefined : i18n.t.board.emptyText[kind];
	});
	const more = $derived(data.total > data.posts.length && data.search.rows < MOST_ROWS);
</script>

<svelte:head>
	<title>{i18n.t.header[data.board]} · {i18n.t.siteName}</title>
	<meta name="description" content={i18n.t.board.intro} />
</svelte:head>

{#snippet notFound()}
	{#if !data.readOnly}
		<p class="not-found">
			{i18n.t.board.notFound[kind]}
			<a class="text-link" href={toPost}>
				{data.person ? i18n.t.board.post : i18n.t.board.signInToPost}
			</a>
		</p>
	{/if}
{/snippet}

<div class="heading">
	<h1>{i18n.t.board.title}</h1>
	<p>{i18n.t.board.intro}</p>
</div>

<div class="columns">
	<div class="list">
		<SearchBox
			search={{ text: data.search.text, choice: data.search.sort }}
			label={i18n.t.board.title}
			example={i18n.t.board.searchExample[kind]}
			hint={i18n.t.board.searchHint[kind]}
			menu={{
				name: 'sort',
				label: i18n.t.board.sort,
				choices: SORTS.map((sort) => ({ value: sort, label: i18n.t.board.sorts[kind][sort] }))
			}}
			{address}
		/>

		<section aria-labelledby="list-title">
			<h2 id="list-title" class="read-out">{i18n.t.header[data.board]}</h2>
			<p role="status" class="count" class:read-out={!data.asked || data.total === 0}>
				{#if data.total === 0}
					{nothing}
				{:else if data.asked}
					{i18n.t.board.matches(kind, data.total, data.search.text)}
				{/if}
			</p>

			{#if data.total === 0}
				<EmptyList icon={IconEmpty} title={nothing} text={hint} said>
					{#if !data.readOnly && !isNear && !isNumber}
						<a class="button" href={toPost}>
							{#if data.person}
								<IconPlus size={20} aria-hidden="true" />{i18n.t.board.post}
							{:else}
								<IconLogin size={20} aria-hidden="true" />{i18n.t.board.signInToPost}
							{/if}
						</a>
					{/if}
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
				</EmptyList>
			{:else}
				<PostList
					posts={data.posts}
					more={more
						? boardAddress(data.board, { ...data.search, rows: data.search.rows + ROWS_PER_PAGE })
						: undefined}
				/>
				{#if data.asked}{@render notFound()}{/if}
			{/if}
		</section>

		{#if isNear}
			<section class="closest" aria-labelledby="closest-title">
				<h2 id="closest-title">{i18n.t.board.closest.title}</h2>
				<PostList posts={data.closest} more={undefined} />
				{@render notFound()}
			</section>
		{/if}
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

	.not-found {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 10px;
		margin-top: 24px;
		color: var(--text-2);
	}

	aside {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.closest {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 8px;
	}

	.closest h2,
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
</style>
