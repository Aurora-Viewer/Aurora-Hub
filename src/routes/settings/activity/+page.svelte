<script lang="ts">
	import IconEmpty from '@tabler/icons-svelte/icons/history';
	import type { Deed } from '#lib/activity.ts';
	import {
		blogPostAddress,
		crashAddress,
		epicAddress,
		postAddress,
		settingsAddress,
		taskAddress,
		testAddress
	} from '#lib/address.ts';
	import { callEntry } from '#lib/archive.ts';
	import { ROWS_PER_PAGE } from '#lib/board.ts';
	import EmptyList from '#lib/components/EmptyList.svelte';
	import { callCrash } from '#lib/crashes.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	// Who did what in the team, the newest first.
	let { data }: PageProps = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.settings.log);

	/** Nobody did it, or their account is deleted. */
	function sayNobody(deed: Deed): string {
		if (deed.is === 'github') return 'GitHub';
		return deed.is === 'freeze' && deed.byItself ? t.hub : t.deleted;
	}

	function say(deed: Deed): string {
		const { roles, members, settings, status, work, tasks, tests } = i18n.t;
		switch (deed.is) {
			case 'status':
				return t.status(status(deed.post.kind, deed.status, deed.releasedIn));
			case 'update':
			case 'publish':
			case 'reject':
			case 'not-yet':
			case 'hide':
			case 'not-spam':
			case 'adult':
			case 'not-adult':
			case 'hide-comment':
			case 'keep':
			case 'keep-comment':
			case 'show-comment':
				return t[deed.is];
			case 'merge':
			case 'separate':
				return t[deed.is](deed.other.title);
			case 'role':
				return t.role(deed.username ?? t.deleted, roles[deed.before], roles[deed.after]);
			case 'photo':
				return t.photo(deed.username ?? t.deleted);
			case 'blocked':
				return t.blocked(
					deed.username ?? t.deleted,
					deed.until && i18n.t.day(deed.until, data.now)
				);
			case 'unblocked':
				return t.unblocked(deed.username ?? t.deleted);
			case 'feed':
				return i18n.t.feed.log[deed.what](deed.username ?? t.deleted);
			case 'right':
				return t.right(roles[deed.role], members.rights[deed.right].title, deed.has);
			case 'setting': {
				const { title, choice } = settings.values[deed.name];
				return t.setting(title, choice(deed.before), choice(deed.after));
			}
			case 'issue':
				return t.issue(deed.number, deed.made, deed.anyway);
			case 'github':
				return t.github(deed.project, deed.connected);
			case 'ai':
				return t.ai(deed.connected);
			case 'freeze':
				return t.freeze(deed.on, deed.until);
			case 'freeze-every-week':
				return t.freezeEveryWeek(deed.on);
			case 'release':
				return t.release(deed.before, deed.after, deed.many);
			case 'label':
				return t.label[deed.did](deed.name);
			case 'assigned':
			case 'taken':
			case 'let-go':
			case 'unassigned':
				return ('task' in deed ? tasks : work).log[deed.is](deed.username ?? t.deleted);
			case 'highlighted':
			case 'unhighlighted':
				return ('task' in deed ? tasks : work).log[deed.is];
			case 'task-made':
				return tasks.log.made;
			case 'task-removed':
				return tasks.log.removed;
			case 'task-moved':
				return tasks.log.moved(tasks.columns[deed.column]);
			case 'epic-made':
				return tasks.log.epicMade;
			case 'epic-closed':
				return tasks.log.epicClosed;
			case 'test-made':
			case 'test-closed':
			case 'test-removed':
				return tests.log[deed.is];
			case 'take-work':
				return work.log.taking(deed.on);
			case 'blog':
				return i18n.t.blog.log[deed.did];
			case 'archive':
				return i18n.t.archive.log(callEntry(deed.number));
			case 'import':
				return i18n.t.importing.log[deed.did](deed.count, deed.changed);
			case 'crash': {
				const { log } = i18n.t.crashes;
				if (deed.what === 'linked') return log.linked(deed.problem);
				if (deed.what === 'driver' || deed.what === 'open') return log[deed.what];
				return log[deed.what](deed.text ?? '');
			}
		}
	}
</script>

<svelte:head>
	<title>{i18n.t.settings.activity} · {i18n.t.siteName}</title>
</svelte:head>

{#if data.rows.length === 0}
	<EmptyList icon={IconEmpty} title={t.empty} text={t.emptyHint} />
{:else}
	<ul>
		{#each data.rows as { key, who, via, at, deed } (key)}
			<li>
				<div class="who">
					<p>{who ?? sayNobody(deed)}</p>
					{#if via}<p class="via">{i18n.t.agents.via(via)}</p>{/if}
				</div>
				<div class="what">
					<p>
						{say(deed)}
						{#if 'undone' in deed && deed.undone}<span class="undone">{t.undone}</span>{/if}
					</p>
					{#if 'post' in deed}
						<a href={postAddress(deed.post)}>{deed.post.title}</a>
					{:else if 'epic' in deed}
						<a href={epicAddress(deed.epic.id)}>{deed.epic.title}</a>
					{:else if 'task' in deed && !deed.task.removed}
						<a href={taskAddress(deed.task.id)}>{deed.task.title}</a>
					{:else if 'task' in deed}
						<p class="gone">{deed.task.title}</p>
					{:else if 'test' in deed && !deed.test.removed}
						<a href={testAddress(deed.test.id)}>{deed.test.title}</a>
					{:else if 'test' in deed}
						<p class="gone">{deed.test.title}</p>
					{:else if deed.is === 'blog' && !deed.deleted}
						<a href={blogPostAddress(deed.id)}>{deed.title}</a>
					{:else if deed.is === 'blog'}
						<p class="gone">{deed.title || i18n.t.blog.untitled}</p>
					{:else if deed.is === 'archive'}
						<p class="gone">{deed.title}</p>
					{:else if deed.is === 'crash'}
						<a href={crashAddress(deed.crash.id)}>
							{callCrash(i18n.t.crashes.kinds, deed.crash)}
						</a>
					{/if}
				</div>
				<time datetime={at.toISOString()}>{i18n.t.ago(at, data.now)}</time>
			</li>
		{/each}
	</ul>
	{#if data.more}
		<a
			class="button quiet"
			href={settingsAddress('activity', data.shown + ROWS_PER_PAGE)}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{i18n.t.board.showMore}
		</a>
	{/if}
{/if}

<style>
	li {
		display: grid;
		grid-template-columns: 220px minmax(0, 1fr) auto;
		gap: 0 24px;
		padding-block: 14px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.who {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.via {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
		font-weight: 400;
	}

	.what {
		min-width: 0;
	}

	.gone {
		color: var(--text-2);
	}

	.undone {
		margin-left: 6px;
		padding: 2px 8px;
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text-2);
		font-size: 14px;
		line-height: 20px;
		white-space: nowrap;
	}

	time {
		color: var(--text-3);
		font-size: 15px;
	}

	.button {
		margin-top: 24px;
	}

	@media (max-width: 700px) {
		li {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 0 16px;
		}

		.what {
			grid-area: 2 / 1 / auto / -1;
		}
	}
</style>
