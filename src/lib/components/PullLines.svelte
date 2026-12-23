<script
	lang="ts"
	generics="Line extends Pick<MyPull, 'number' | 'title' | 'step' | 'address'> & { author?: string }"
>
	import type { Snippet } from 'svelte';
	import type { ResolvedPathname } from '$app/types';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { MyPull } from '#lib/pulls.ts';
	import { PULL_LOOKS } from './looks.ts';

	// Other pull requests, one line each. A press opens it on the same page, or else on GitHub.
	interface Props {
		title: string;
		pulls: Line[];
		address?: (number: number) => ResolvedPathname;
		/** What the end of a line says, when it is not where the pull request is. */
		end?: Snippet<[Line]>;
	}
	let { title, pulls, address, end }: Props = $props();
	const i18n = getI18n();
	const id = $props.id();
</script>

{#snippet line(pull: Line)}
	{@const { number, title, step, author } = pull}
	{@const { icon: Icon, color } = PULL_LOOKS[step]}
	<span class="title">{title}</span>
	<span class="number">#{number}</span>
	{#if author}<span class="author">{author}</span>{/if}
	{#if end}
		<span class="end">{@render end(pull)}</span>
	{:else}
		<span class="end step" style:color>
			<Icon size={18} aria-hidden="true" />{i18n.t.pulls.steps[step]}
		</span>
	{/if}
{/snippet}

{#if pulls.length > 0}
	<section aria-labelledby={id}>
		<h2 {id}>{title}</h2>
		<ul>
			{#each pulls as pull (pull.number)}
				<li>
					{#if address}
						<a href={address(pull.number)}>{@render line(pull)}</a>
					{:else}
						<a href={pull.address} target="_blank" rel="external noopener">{@render line(pull)}</a>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section {
		margin-top: 32px;
	}

	h2 {
		margin-bottom: 8px;
		font-size: 18px;
		line-height: 26px;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 0;
		list-style: none;
	}

	a {
		display: flex;
		align-items: center;
		gap: 4px 20px;
		min-height: 60px;
		padding: 12px 20px;
		border-radius: var(--radius-card);
		background: var(--surface);
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	a:hover {
		background: var(--surface-2);
		text-decoration: none;
	}

	.title {
		min-width: 0;
		overflow: hidden;
		color: var(--text);
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.number {
		color: var(--text-3);
	}

	.end {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 8px 20px;
		margin-left: auto;
	}

	.step {
		gap: 8px;
		font-weight: 600;
	}

	@media (max-width: 700px) {
		a {
			flex-wrap: wrap;
			padding-inline: 16px;
		}

		.title {
			flex: 1 0 100%;
			white-space: normal;
		}
	}
</style>
