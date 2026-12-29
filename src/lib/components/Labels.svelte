<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconOpen from '@tabler/icons-svelte/icons/chevron-down';
	import IconEdit from '@tabler/icons-svelte/icons/pencil';
	import IconRemove from '@tabler/icons-svelte/icons/x';
	import { getI18n } from '#lib/i18n/context.ts';
	import { LONGEST_LABEL, type Freeze, type Label, type PostLabels } from '#lib/labels.ts';
	import { can, type Holder } from '#lib/roles.ts';
	import LabelButton from './LabelButton.svelte';
	import LabelList from './LabelList.svelte';

	// The labels of a post, a task or an epic: one line, that opens to choose them, and to change the
	// list for all of them.
	interface Props {
		labels: PostLabels;
		who: Holder;
		/** While it lasts, only a founder can add what would let it start on GitHub. */
		freeze?: Freeze | undefined;
		/** Chooses those it has. */
		mayChoose?: boolean;
		/** Changes the list, where the page can. */
		mayEdit?: boolean;
		/** One fact among others (.fact in app.css): the whole line opens it. */
		fact?: boolean;
	}
	let {
		labels,
		who,
		freeze,
		mayChoose = can(who, 'change-posts'),
		mayEdit = can(who, 'labels-and-epics'),
		fact = false
	}: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.labels);

	const its = $derived(labels.all.filter(({ id }) => labels.has.includes(id)));
	const groups = $derived([
		{ title: t.kinds, labels: labels.all.filter(({ isKind }) => isKind) },
		{ title: t.parts, labels: labels.all.filter(({ isKind }) => !isKind) }
	]);
	/** During the freeze, these would let it start. */
	const isLocked = ({ id, inFreeze }: Label) =>
		!!freeze && inFreeze && !can(who, 'freeze') && !labels.has.includes(id);

	let open = $state<'choose' | 'list'>();
	/** The label that would go for good. */
	let going = $state<Label>();
	let name = $state('');
	let wrong = $state<string>();
	let whole = $state<HTMLElement>();

	async function show(what: typeof open, focus: string) {
		open = what;
		going = undefined;
		wrong = undefined;
		await tick();
		whole?.querySelector<HTMLElement>(focus)?.focus();
	}

	const reasons = $derived<Record<string, string>>({
		name: t.name,
		known: t.known,
		frozen: t.locked(freeze?.labels ?? [])
	});
	const send: SubmitFunction =
		({ submitter }) =>
		async ({ result, update }) => {
			if (result.type === 'redirect') return update();
			if (result.type === 'success') {
				wrong = undefined;
				// What was typed is in the list now.
				if (submitter?.classList.contains('add')) name = '';
				if (going) await show('list', 'input');
			} else {
				const why = result.type === 'failure' ? String(result.data?.['team']) : '';
				wrong = reasons[why] ?? i18n.t.teamHalf.failed;
			}
			await refreshAll();
		};
</script>

{#if its.length > 0 || mayChoose}
	<section bind:this={whole} class:among={fact} aria-labelledby="labels-title">
		<div class={fact && !open ? 'fact' : 'line'}>
			<h3 id="labels-title">{open === 'list' ? t.edit : t.title}</h3>
			{#if !open}
				{#if its.length > 0}<LabelList labels={its} name={t.title} />
				{:else}<p class="none">{t.none}</p>{/if}
				{#if mayChoose}
					<button
						type="button"
						class="change"
						aria-label={t.change}
						title={t.change}
						onclick={() => void show('choose', '[aria-pressed]')}
					>
						{#if fact}<IconOpen size={20} aria-hidden="true" />
						{:else}<IconEdit size={18} aria-hidden="true" />{/if}
					</button>
				{/if}
			{/if}
		</div>

		{#if open === 'choose'}
			<form method="POST" action="?/label" use:enhance={send}>
				{#each groups as { title, labels: some } (title)}
					<div class="group" role="group" aria-label={title}>
						<p>{title}</p>
						<div class="some">
							{#each some as label (label.id)}
								<LabelButton {label} on={labels.has.includes(label.id)} locked={isLocked(label)} />
							{/each}
						</div>
					</div>
				{/each}
			</form>
			{#if labels.all.some(isLocked)}
				<p class="hint">{t.locked(freeze?.labels ?? [])}</p>
			{/if}
		{:else if open === 'list'}
			<form method="POST" action="?/addLabel" class="new" use:enhance={send}>
				<label for="new-label">{t.new}</label>
				<div>
					<input
						id="new-label"
						name="name"
						bind:value={name}
						maxlength={LONGEST_LABEL}
						placeholder={t.example}
						autocomplete="off"
						aria-invalid={wrong ? 'true' : undefined}
						aria-describedby={wrong ? 'labels-wrong' : undefined}
						required
					/>
					<button class="button add">{t.add}</button>
				</div>
			</form>
		{/if}
		{#if wrong}
			<p class="wrong" id="labels-wrong" role="alert">
				<IconAlert size={20} aria-hidden="true" />{wrong}
			</p>
		{/if}
		{#if open === 'list'}
			{#if going}
				<form method="POST" action="?/removeLabel" class="ask" use:enhance={send}>
					<p id="labels-ask">{t.ask(going.name)}</p>
					<input type="hidden" name="label" value={going.id} />
					<div class="buttons">
						<button class="button destroy yes" aria-describedby="labels-ask">{t.yes}</button>
						<button type="button" class="text-link" onclick={() => void show('list', 'input')}>
							{i18n.t.teamHalf.cancel}
						</button>
					</div>
				</form>
			{:else}
				<ul class="some">
					{#each groups[1]?.labels ?? [] as label (label.id)}
						<li>
							{label.name}
							<button
								type="button"
								aria-label={t.remove(label.name)}
								title={t.remove(label.name)}
								onclick={() => {
									void show('list', '.yes');
									going = label;
								}}
							>
								<IconRemove size={16} aria-hidden="true" />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		{#if open && !going}
			<div class="buttons">
				{#if open === 'choose'}
					<button type="button" class="text-link" onclick={() => void show(undefined, '.change')}>
						{t.done}
					</button>
					{#if mayEdit}
						<button type="button" class="text-link" onclick={() => void show('list', 'input')}>
							{t.edit}
						</button>
					{/if}
				{:else}
					<button
						type="button"
						class="text-link"
						onclick={() => void show('choose', '[aria-pressed]')}
					>
						{t.back}
					</button>
				{/if}
			</div>
		{/if}
	</section>
{/if}

<style>
	section,
	form,
	.group {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	section {
		padding-top: 12px;
		border-top: 1px solid var(--divider);
	}

	.among {
		padding-top: 0;
		border-top: 0;
	}

	.fact h3 {
		color: inherit;
		font-weight: 400;
	}

	/* Its button is as large as the line. */
	.fact .change {
		width: 20px;
		height: 22px;
		color: var(--text-3);
	}

	.fact .change:hover {
		background: transparent;
	}

	.fact .change::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 16px;
		min-height: 32px;
	}

	h3,
	.group p,
	.new label {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.none,
	.hint {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.group {
		gap: 6px;
	}

	.group p {
		color: var(--text-3);
		font-weight: 400;
	}

	.some {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding: 0;
		list-style: none;
	}

	.change,
	li button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	.change:hover,
	li button:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	li {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding-left: 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		font-size: 15px;
		line-height: 22px;
	}

	.new {
		gap: 6px;
	}

	.new div,
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 16px;
	}

	.new input {
		flex: 1 1 180px;
		min-width: 0;
		height: 48px;
		padding-inline: 16px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
	}

	.new input:focus {
		border-color: var(--violet);
	}

	.new input[aria-invalid='true'] {
		border-color: var(--danger);
	}

	.wrong {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.wrong > :global(svg) {
		flex: none;
	}

	.new .button,
	.buttons .button {
		min-height: 48px;
		padding-inline: 20px;
	}

	.buttons .button {
		width: auto;
	}
</style>
