<script lang="ts">
	import { enhance } from '$app/forms';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconAdd from '@tabler/icons-svelte/icons/plus';
	import IconNone from '@tabler/icons-svelte/icons/writing';
	import IconNothing from '@tabler/icons-svelte/icons/zoom-exclamation';
	import { blogAddress } from '#lib/address.ts';
	import { BLOG_STATES } from '#lib/blog.ts';
	import { ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';
	import BlogLine from './BlogLine.svelte';

	// The posts of Aurora's site, for who writes them.
	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	const title = $derived(i18n.t.teamPages.blog);
	const { search } = $derived(data);
</script>

<svelte:head>
	<title>{title} · {i18n.t.siteName}</title>
</svelte:head>

<div class="heading">
	<h1>{title}</h1>
	<form method="POST" action="?/add" use:enhance>
		<button class="button"><IconAdd size={20} aria-hidden="true" />{t.add}</button>
	</form>
</div>

<div class="result" role="status">
	{#if data.removed}
		<p><IconDone size={20} aria-hidden="true" />{t.did.deleted(data.removed.title)}</p>
		<form method="POST" action="?/putBack" use:enhance>
			<input type="hidden" name="post" value={data.removed.id} />
			<button class="text-link">{i18n.t.teamHalf.undo}</button>
		</form>
	{/if}
</div>
{#if form?.late}
	<p class="result wrong" role="alert">
		<IconAlert size={20} aria-hidden="true" />{i18n.t.teamHalf.late}
	</p>
{/if}

{#if data.total === 0}
	<EmptyList icon={IconNone} title={t.none} text={t.noneHint} />
{:else}
	<SearchBox
		search={{ text: search.text, choice: search.state ?? '' }}
		label={t.search}
		example={t.example}
		hint={t.hint}
		menu={{
			name: 'state',
			label: t.show,
			choices: [
				{ value: '', label: t.shown.all },
				...BLOG_STATES.map((one) => ({ value: one, label: t.shown[one] }))
			]
		}}
		address={(text: string, state: string) =>
			blogAddress({ text, state: BLOG_STATES.find((one) => one === state) })}
	/>
	{#if data.rows.length > 0}
		<ul>
			{#each data.rows as post (post.id)}
				<li><BlogLine {post} now={data.now} /></li>
			{/each}
		</ul>
		{#if data.more}
			<a
				class="button quiet more"
				href={blogAddress({ ...search, rows: search.rows + ROWS_PER_PAGE })}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
			>
				{i18n.t.board.showMore}
			</a>
		{/if}
	{:else}
		<div class="nothing">
			<EmptyList icon={IconNothing} title={t.notFound} text={t.notFoundHint} />
		</div>
	{/if}
{/if}

<style>
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 16px 24px;
		margin-bottom: 24px;
	}

	.result {
		margin-block: -8px 16px;
	}

	ul {
		margin: 16px -16px 0;
	}

	.nothing,
	.more {
		margin-top: 16px;
	}

	@media (max-width: 700px) {
		ul {
			margin-inline: 0;
		}
	}
</style>
