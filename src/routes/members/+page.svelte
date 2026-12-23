<script lang="ts">
	import IconNobody from '@tabler/icons-svelte/icons/user-search';
	import { tick } from 'svelte';
	import type { SubmitFunction } from '$app/forms';
	import { membersAddress } from '#lib/address.ts';
	import { MOST_ROWS, ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import { readRole, writeMemberSearch, type MemberAnswer } from '#lib/members.ts';
	import { ROLES } from '#lib/roles.ts';
	import type { PageProps } from './$types';
	import MemberLine from './MemberLine.svelte';
	import RoleAnswer from './RoleAnswer.svelte';

	let { data, form }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.members);

	// Someone who gets another role stays where they are in the list: it is only sorted again when it
	// is read again.
	const read = $derived(data.members);
	const came = $derived<MemberAnswer | undefined>(form ?? undefined);
	let shown = $derived({ members: read, answer: came });
	const about = $derived.by(() => {
		const { answer } = shown;
		if (!answer) return undefined;
		if ('changed' in answer) return answer.changed.id;
		return 'ask' in answer ? answer.ask : answer.id;
	});
	const inList = $derived(shown.members.some(({ id }) => id === about));

	/** The menu of a member: where the focus goes once a button is gone. */
	const focusMenu = async (id: string) => {
		await tick();
		document.getElementById(`role-${id}`)?.focus();
	};

	const send: SubmitFunction =
		({ submitter }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			const answer =
				result.type === 'error' ? { why: 'failed' as const } : (result.data as MemberAnswer);
			let { members } = shown;
			if ('changed' in answer) {
				const { id, after } = answer.changed;
				members = members.map((one) => (one.id === id ? { ...one, role: after } : one));
			}
			shown = { members, answer };
			// "Undo" and "Yes" are gone. A menu that was used is still there.
			if (submitter && 'changed' in answer) await focusMenu(answer.changed.id);
		};

	function cancel(id: string) {
		shown = { ...shown, answer: undefined };
		void focusMenu(id);
	}

	const address = (text: string, role: string) => membersAddress({ text, role: readRole(role) });
	const action = $derived.by(() => {
		const search = writeMemberSearch(data.search);
		return search ? `?/role&${search}` : '?/role';
	});
	const more = $derived(data.total > data.members.length && data.search.rows < MOST_ROWS);
</script>

<svelte:head>
	<title>{i18n.t.teamPages.members} · {i18n.t.siteName}</title>
</svelte:head>

<SearchBox
	search={{ text: data.search.text, choice: data.search.role ?? '' }}
	label={t.search}
	example={t.example}
	hint={t.hint}
	menu={{
		name: 'role',
		label: t.role,
		choices: [
			{ value: '', label: t.everyone },
			...ROLES.map((role) => ({ value: role, label: i18n.t.roles[role] }))
		]
	}}
	{address}
/>

<section aria-labelledby="list-title">
	<h2 id="list-title" class="read-out">{t.list}</h2>
	<p role="status" class="count" class:read-out={!data.search.text && !data.search.role}>
		{data.total === 0 ? '' : t.found(data.total)}
	</p>
	{#if !inList}
		<RoleAnswer answer={shown.answer} {action} {send} />
	{/if}

	{#if data.total === 0}
		<EmptyList icon={IconNobody} title={t.none} text={t.noneHint} />
	{:else}
		<ul>
			{#each shown.members as member (member.id)}
				<li>
					<MemberLine
						{member}
						me={member.id === data.me}
						now={data.at}
						answer={member.id === about ? shown.answer : undefined}
						{action}
						{send}
						back={membersAddress(data.search)}
						oncancel={() => cancel(member.id)}
					/>
				</li>
			{/each}
		</ul>
	{/if}
	{#if more}
		<a
			class="button quiet"
			href={membersAddress({ ...data.search, rows: data.search.rows + ROWS_PER_PAGE })}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{i18n.t.board.showMore}
		</a>
	{/if}
</section>

<style>
	section {
		margin-top: 16px;
	}

	.count {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.button {
		margin-top: 24px;
	}
</style>
