<script lang="ts">
	import IconLock from '@tabler/icons-svelte/icons/lock';
	import type { SubmitFunction } from '$app/forms';
	import type { ResolvedPathname } from '$app/types';
	import Asking from '#lib/components/Asking.svelte';
	import ChoiceMenu from '#lib/components/ChoiceMenu.svelte';
	import MetaLine from '#lib/components/MetaLine.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { MemberAnswer, MemberRow } from '#lib/members.ts';
	import { ROLES } from '#lib/roles.ts';
	import RoleAnswer from './RoleAnswer.svelte';

	// Someone, and the menu that gives them another role.
	interface Props {
		member: MemberRow;
		me: boolean;
		now: Date;
		/** What the last button did, when it was about them. */
		answer: MemberAnswer | undefined;
		action: string;
		send: SubmitFunction;
		/** This list, without its question. */
		back: ResolvedPathname;
		oncancel: () => void;
	}
	let { member, me, now, answer, action, send, back, oncancel }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.members);
	const choices = $derived(ROLES.map((role) => ({ value: role, label: i18n.t.roles[role] })));
	const asking = $derived(!!answer && 'ask' in answer);
</script>

<div class="row">
	<Photo username={member.username} photo={member.photo} mine={me} />
	<div class="text">
		<h3>
			{member.username}
			{#if me}<span class="me">({t.you})</span>{/if}
		</h3>
		<MetaLine>
			<span>{i18n.t.profile.since(member.since)}</span>
			<span>{t.posts(member.posts)}</span>
			{#if member.blocked}
				<span class="blocked">
					{i18n.t.blocks.member(member.blocked.until && i18n.t.day(member.blocked.until, now))}
				</span>
			{/if}
		</MetaLine>
	</div>
	<div class="role">
		{#if member.role === 'founder'}
			<p class="locked" id="role-{member.id}" tabindex="-1">
				<IconLock size={18} aria-hidden="true" />{i18n.t.roles.founder}
				<span class="read-out">{t.locked}</span>
			</p>
		{:else}
			<ChoiceMenu
				id="role-{member.id}"
				name="to"
				value={member.role}
				{choices}
				label={t.roleOf(member.username)}
				save={t.save}
				{action}
				{send}
			>
				<input type="hidden" name="id" value={member.id} />
			</ChoiceMenu>
		{/if}
	</div>
	<div class="under">
		{#if asking}
			<Asking
				question={t.askFounder(member.username)}
				yes={t.yesFounder}
				{action}
				{send}
				cancel={back}
				{oncancel}
			>
				<input type="hidden" name="id" value={member.id} />
				<input type="hidden" name="to" value="founder" />
				<input type="hidden" name="sure" value="yes" />
			</Asking>
		{/if}
		<RoleAnswer {answer} {action} {send} />
	</div>
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr) 260px;
		align-items: center;
		gap: 0 16px;
		padding-block: 14px;
	}

	h3 {
		font-size: 17px;
		line-height: 26px;
		overflow-wrap: anywhere;
	}

	.me {
		color: var(--text-3);
		font-weight: 400;
	}

	.text :global(p > :first-child::first-letter) {
		text-transform: uppercase;
	}

	.blocked {
		color: var(--amber);
	}

	.locked {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding-inline: 16px;
		color: var(--text-2);
		font-size: 16px;
	}

	.locked:focus-visible {
		outline: none;
	}

	.under {
		grid-column: 2 / -1;
	}

	@media (max-width: 700px) {
		.row {
			grid-template-columns: 40px minmax(0, 1fr);
		}

		.role {
			grid-column: 2;
			margin-top: 8px;
		}

		.locked {
			min-height: 0;
			padding-inline: 0;
		}
	}
</style>
