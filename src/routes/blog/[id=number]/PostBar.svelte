<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconNext from '@tabler/icons-svelte/icons/arrow-right';
	import { blogPostAddress } from '#lib/address.ts';
	import type { BlogPage } from '#lib/blog.ts';
	import { BLOG_LOOKS } from '#lib/components/looks.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { Saving } from './saver.svelte.ts';

	// The two steps of a post, where it is, and whether what one just wrote is saved.
	interface Props {
		post: BlogPage;
		step: 'write' | 'publish';
		saving: Saving;
	}
	let { post, step, saving }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.blog);
	const Icon = $derived(BLOG_LOOKS[post.state].icon);
	const steps = $derived([
		{ name: 'write', label: t.write, address: blogPostAddress(post.id) },
		{
			name: 'publish',
			label: t.publish,
			address: blogPostAddress(post.id, { step: 'publish' })
		}
	]);
	const quiet = $derived.by(() => {
		if (saving === 'saved') return t.saving.saved;
		return saving === 'waiting' || saving === 'sending' ? t.saving.sending : '';
	});
	const loud = $derived(saving === 'failed' || saving === 'signed-out' ? t.saving[saving] : '');
</script>

<div class="bar">
	<nav aria-label={t.steps}>
		<ol>
			{#each steps as { name, label, address }, index (name)}
				<li>
					<a href={address} aria-current={name === step ? 'step' : undefined}>
						<span class="number" aria-hidden="true">{index + 1}</span>{label}
					</a>
				</li>
			{/each}
		</ol>
	</nav>
	<div class="where">
		<p class="quiet" role="status">{quiet}</p>
		<p class="state" style:color={BLOG_LOOKS[post.state].color}>
			<Icon size={20} aria-hidden="true" />{t.states[post.state]}
		</p>
		{#if step === 'write' && post.state !== 'published'}
			<a class="button" href={blogPostAddress(post.id, { step: 'publish' })}>
				{t.next}<IconNext size={20} aria-hidden="true" />
			</a>
		{/if}
	</div>
</div>
{#if loud}
	<p class="loud" role="alert"><IconAlert size={20} aria-hidden="true" />{loud}</p>
{/if}

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 32px;
	}

	ol {
		display: flex;
		gap: 4px;
		padding: 4px;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
	}

	nav a {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding-inline: 14px 18px;
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: 16px;
		font-weight: 600;
	}

	nav a:hover {
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
	}

	nav a[aria-current] {
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	.number {
		width: 24px;
		height: 24px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 14px;
		line-height: 20px;
	}

	[aria-current] .number {
		background: var(--violet-soft);
	}

	.where {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 24px;
	}

	.state {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	.quiet {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.loud {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		margin-top: 16px;
		color: var(--danger);
		font-size: 16px;
		line-height: 24px;
		font-weight: 600;
	}

	/* Nothing is saved by itself. */
	@media (scripting: none) {
		.quiet {
			display: none;
		}
	}

	@media (max-width: 700px) {
		nav,
		ol {
			width: 100%;
		}

		li {
			flex: 1;
		}

		.where {
			width: 100%;
			justify-content: space-between;
		}

		.quiet {
			order: 1;
		}

		.button {
			order: 2;
			width: 100%;
		}
	}
</style>
