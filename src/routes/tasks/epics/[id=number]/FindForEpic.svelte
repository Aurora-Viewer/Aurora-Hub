<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { epicAddress } from '#lib/address.ts';
	import FindField from '#lib/components/FindField.svelte';
	import WorkThing from '#lib/components/WorkThing.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { EpicFound } from '#lib/tasks.ts';

	// What can be added to an epic: the open tasks, problems and ideas that say what was typed.
	interface Props {
		epic: number;
		/** What was looked for, as the address has it. */
		find: string;
		found: EpicFound[] | undefined;
		send: SubmitFunction;
	}
	let { epic, find, found, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.epics);
	const address = (find: string) => epicAddress(epic, { find });
</script>

<section aria-labelledby="find-title">
	<h2 id="find-title">{t.find}</h2>
	<FindField {find} labelledby="find-title" hint={t.findHint} example={t.findExample} {address} />
	<p class="read-out" role="status">{found && t.found(found.length)}</p>
	{#if found && found.length > 0}
		<ul>
			{#each found as item (`${item.of}-${String(item.id)}`)}
				<li>
					<WorkThing {item} narrow>
						<form method="POST" action="?/put" use:enhance={send}>
							<input type="hidden" name={item.of} value={item.id} />
							<input type="hidden" name="from" value={item.epic?.id ?? ''} />
							<button class="text-link" aria-label={t.putThis(item.title)}>{t.put}</button>
						</form>
					</WorkThing>
					{#if item.epic}<p class="elsewhere">{t.elsewhere(item.epic.title)}</p>{/if}
				</li>
			{/each}
		</ul>
	{:else if found}
		<p class="nothing">{t.notFound}</p>
	{/if}
</section>

<style>
	section {
		min-width: 0;
	}

	h2 {
		font-size: 17px;
		line-height: 30px;
	}

	.nothing {
		margin-top: 16px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 20px;
	}

	ul {
		margin-top: 8px;
	}

	li {
		padding-block: 4px;
	}

	li + li {
		border-top: 1px solid var(--divider);
	}

	.elsewhere {
		margin: 0 0 6px 32px;
		color: var(--text-3);
		font-size: 14px;
		line-height: 20px;
		overflow-wrap: anywhere;
	}

	button {
		margin-right: -4px;
	}
</style>
