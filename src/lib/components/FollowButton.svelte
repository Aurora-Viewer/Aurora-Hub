<script lang="ts">
	import { enhance } from '$app/forms';
	import IconStar from '@tabler/icons-svelte/icons/star';
	import IconStarFilled from '@tabler/icons-svelte/icons/star-filled';
	import { page } from '$app/state';
	import { postAddress, signInFor } from '#lib/address.ts';
	import type { Answer, Kind } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import { stay } from '#lib/stay.ts';

	interface Props {
		post: { id: number; kind: Kind; followed: boolean };
		ondone?: (answer: Answer | undefined) => void;
		/** How the page is brought up to date: src/lib/stay.ts. */
		bring?: () => Promise<void>;
		/** What it is about, when the page has several. */
		describedby?: string;
		/** On a phone, only the star. */
		short?: boolean;
	}
	let { post, ondone, bring, describedby, short = false }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.post);
</script>

{#if page.data.person}
	<form method="POST" action="{postAddress(post)}?/follow" use:enhance={stay(ondone, bring)}>
		<input type="hidden" name="wanted" value={post.followed ? 'no' : 'yes'} />
		<button
			class="button quiet"
			class:short
			aria-pressed={post.followed}
			aria-describedby={describedby}
			aria-label={(post.followed ? t.followingThis : t.followThis)[post.kind]}
		>
			{#if post.followed}
				<IconStarFilled size={20} aria-hidden="true" /><span>{t.following}</span>
			{:else}
				<IconStar size={20} aria-hidden="true" /><span>{t.follow}</span>
			{/if}
		</button>
	</form>
{:else}
	<a class="button quiet" href={signInFor(post, 'follow')} aria-label={t.signInToFollow[post.kind]}>
		<IconStar size={20} aria-hidden="true" />{t.follow}
	</a>
{/if}

<style>
	.button {
		min-height: 48px;
		padding-inline: 16px;
		font-size: 16px;
	}

	[aria-pressed='true'] {
		border-color: var(--violet);
		background: var(--violet-soft);
		color: var(--violet-text);
	}

	@media (max-width: 700px) {
		.short {
			width: 48px;
			padding: 0;
		}

		.short span {
			display: none;
		}
	}
</style>
