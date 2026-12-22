<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { HolderOf, RequestRow, RequestState } from '#lib/requests.ts';
	import { REQUEST_LOOKS } from './looks.ts';
	import MetaLine from './MetaLine.svelte';

	// One line of a list of private requests: someone's own, or the team's inbox.
	interface Props {
		request: RequestRow & { author?: string; holder?: HolderOf | null };
		address: ResolvedPathname;
		/** It is the one that is open. */
		here: boolean;
		/** The person who wrote it and the team do not say it the same way. */
		states: Record<RequestState, string>;
		now: Date;
	}
	let { request, address, here, states, now }: Props = $props();
	const i18n = getI18n();
	const look = $derived(REQUEST_LOOKS[request.state]);
	const Icon = $derived(look.icon);
</script>

<a href={address} aria-current={here ? 'page' : undefined}>
	<strong>{request.subject}</strong>
	<MetaLine>
		<span class="state" style:color={look.color}>
			<Icon size={16} aria-hidden="true" />{states[request.state]}
		</span>
		{#if request.author}<span>{request.author}</span>{/if}
		<span class="topic">{i18n.t.contact.topics[request.topic].name}</span>
		<time datetime={request.at.toISOString()}>{i18n.t.ago(request.at, now)}</time>
		{#if request.holder && request.state !== 'closed'}
			<span>
				{request.holder.mine
					? i18n.t.inbox.holder.mine
					: i18n.t.inbox.holder.other(request.holder.username)}
			</span>
		{/if}
	</MetaLine>
	<span class="excerpt">{request.excerpt}</span>
</a>

<style>
	a {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 16px;
		border-radius: var(--radius-card);
		color: var(--text);
	}

	a:hover {
		background: var(--surface);
		text-decoration: none;
	}

	a:hover strong {
		text-decoration: underline;
	}

	a[aria-current] {
		background: var(--surface-2);
	}

	strong {
		font-size: 19px;
		line-height: 28px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.state {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 600;
	}

	.excerpt {
		overflow: hidden;
		color: var(--text-2);
		font-size: 16px;
		line-height: 24px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Beside the one that is open. */
	@container (max-width: 500px) {
		strong {
			font-size: 17px;
			line-height: 24px;
		}

		.excerpt {
			font-size: 15px;
			line-height: 22px;
		}

		/* So that the rest fits on one line. */
		.topic {
			display: none;
		}
	}
</style>
