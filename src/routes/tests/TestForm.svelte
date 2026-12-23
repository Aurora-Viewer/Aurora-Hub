<script lang="ts">
	import { tick, untrack } from 'svelte';
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconRemove from '@tabler/icons-svelte/icons/trash';
	import { enhance } from '$app/forms';
	import { beforeNavigate, refreshAll } from '$app/navigation';
	import type { ResolvedPathname } from '$app/types';
	import { LONGEST_TITLE } from '#lib/board.ts';
	import { getI18n } from '#lib/i18n/context.ts';
	import {
		LONGEST_BUILD,
		LONGEST_LINK,
		LONGEST_STEP,
		MOST_STEPS,
		NEW_STEP,
		TEST_GROUPS,
		type Askable,
		type TestDraft,
		type TestFormAnswer,
		type TestStep,
		type TestWrong
	} from '#lib/tests.ts';

	// Where a test is written, the first time or again. Everything is sent in one go; without
	// JavaScript, the two buttons of the steps bring the same page back with one more or one less.
	interface Props {
		start: TestDraft;
		askable: Askable[];
		/** They manage tasks: a test can be for one. */
		mayLink: boolean;
		/** The pull request the steps come from. */
		pull?: number | undefined;
		/** What they saw of the test that they change. */
		version?: string;
		/** What the server said, when the page was sent without JavaScript. */
		answer: TestFormAnswer | undefined;
		cancel: ResolvedPathname;
	}
	let { start, askable, mayLink, pull, version, answer, cancel }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.tests.form);

	let count = 0;
	const keyed = (steps: TestStep[]) => steps.map((one) => ({ ...one, key: (count += 1) }));
	const open = (one: TestDraft) => ({ ...one, steps: keyed(one.steps) });
	let draft = $state(untrack(() => open(answer?.draft ?? start)));
	const before = untrack(() => JSON.stringify(start));
	const changed = $derived.by(() => {
		const steps = draft.steps.map(({ text, expect }) => ({ text, expect }));
		return JSON.stringify({ ...draft, steps }) !== before;
	});

	let whole = $state<HTMLFormElement>();
	let busy = $state(false);
	let sent = false;
	let latest = $state<Partial<TestFormAnswer> & { failed?: boolean }>();
	const said = $derived<typeof latest>(latest ?? answer);
	const is = (field: TestWrong) => said?.wrong?.includes(field) ?? false;

	// What the server says of each field, by the name of the field.
	const ABOUT: Record<string, TestWrong[]> = {
		title: ['title'],
		step: ['step', 'steps'],
		link: ['link'],
		due: ['due'],
		task: ['task'],
		post: ['post'],
		others: ['others', 'who'],
		group: ['who'],
		person: ['who']
	};
	/** Something is typed or ticked: what the server said is about what was there before. */
	function putRight({ target }: Event) {
		const about = ABOUT[(target as HTMLInputElement).name] ?? [];
		if (busy || !about.some(is)) return;
		latest = { ...said, wrong: said?.wrong?.filter((field) => !about.includes(field)) };
	}

	/** Puts the title and the steps of a pull request in the place of what is there. */
	export function fill(title: string, steps: TestStep[]) {
		draft.title = title;
		if (steps.length > 0) draft.steps = keyed(steps);
	}

	async function add() {
		draft.steps.push({ ...NEW_STEP, key: (count += 1) });
		await tick();
		whole?.querySelector<HTMLElement>('.steps li:last-child textarea')?.focus();
	}
	async function remove(place: number) {
		draft.steps.splice(place, 1);
		await tick();
		const steps = whole?.querySelectorAll<HTMLElement>('.steps li');
		steps
			?.item(Math.min(place, draft.steps.length - 1))
			.querySelector('textarea')
			?.focus();
	}

	beforeNavigate(({ cancel: stay, to, type }) => {
		if (sent || !changed || (to?.route.id === '/tests/new' && !version)) return;
		// When the whole page closes, the browser asks by itself.
		if (type === 'leave' || !confirm(t.leave)) stay();
	});
</script>

{#snippet trouble(field: TestWrong, words: string)}
	{#if is(field)}
		<p id="{field}-error" class="error">
			<IconAlert size={20} aria-hidden="true" />{words}
		</p>
	{/if}
{/snippet}

<form
	bind:this={whole}
	method="POST"
	action="?/save"
	oninput={putRight}
	use:enhance={({ cancel: stop }) => {
		if (busy) return stop();
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'redirect') {
				sent = true;
				return update();
			}
			latest = result.type === 'failure' ? result.data : { failed: true };
			// What it says now is shown under theirs.
			if (latest?.changed) await refreshAll();
			busy = false;
			await tick();
			whole?.querySelector<HTMLElement>('[aria-invalid="true"], .whole')?.focus();
		};
	}}
>
	<!-- What Enter does: the first button of the form is not the one that removes a step. -->
	<button class="read-out" tabindex="-1" aria-hidden="true">{t.send}</button>
	{#if version}<input type="hidden" name="version" value={version} />{/if}
	{#if pull}<input type="hidden" name="pull" value={pull} />{/if}

	<div class="what">
		<div class="field">
			<label class="name" for="test-title">{t.title}</label>
			<input
				class="words"
				id="test-title"
				name="title"
				autocomplete="off"
				maxlength={LONGEST_TITLE}
				placeholder={t.titleExample}
				aria-invalid={is('title')}
				aria-describedby={is('title') ? 'title-error' : undefined}
				bind:value={draft.title}
			/>
			{@render trouble('title', t.wrong.title)}
		</div>

		<fieldset>
			<legend class="name">{i18n.t.tests.steps}</legend>
			<p class="hint">{version ? t.stepsAgain : t.stepsHint}</p>
			<ol class="steps">
				{#each draft.steps as step, place (step.key)}
					{@const bad = is('step') ? !step.text.trim() : is('steps') && place === 0}
					<li>
						<span class="place" aria-hidden="true">{place + 1}</span>
						<div class="field">
							<label class="read-out" for="step-{step.key}">{t.step(place + 1)}: {t.text}</label>
							<textarea
								class="words"
								id="step-{step.key}"
								name="step"
								rows="1"
								maxlength={LONGEST_STEP}
								placeholder={place === 0 ? t.textExample : t.text}
								aria-invalid={bad}
								aria-describedby={bad ? `${is('steps') ? 'steps' : 'step'}-error` : undefined}
								bind:value={step.text}></textarea>
							<div class="expect">
								<label for="expect-{step.key}">
									{i18n.t.tests.expect}<span class="read-out"> ({t.step(place + 1)})</span>
								</label>
								<textarea
									class="words"
									id="expect-{step.key}"
									name="expect"
									rows="1"
									maxlength={LONGEST_STEP}
									placeholder={place === 0 ? t.expectExample : ''}
									bind:value={step.expect}></textarea>
							</div>
						</div>
						{#if draft.steps.length > 1}
							<button
								class="remove"
								formaction="?/steps"
								name="less"
								value={place}
								aria-label={t.removeStep(place + 1)}
								title={t.removeStep(place + 1)}
								onclick={(event) => {
									event.preventDefault();
									void remove(place);
								}}
							>
								<IconRemove size={20} aria-hidden="true" />
							</button>
						{/if}
					</li>
				{/each}
			</ol>
			{@render trouble('steps', t.wrong.steps)}
			{@render trouble('step', t.wrong.step)}
			{#if draft.steps.length < MOST_STEPS}
				<button
					class="text-link add"
					formaction="?/steps"
					onclick={(event) => {
						event.preventDefault();
						void add();
					}}
				>
					<IconPlus size={20} aria-hidden="true" />{t.addStep}
				</button>
			{/if}
		</fieldset>

		<div class="two">
			<fieldset>
				<legend class="name">{t.which}</legend>
				<div class="field">
					<label class="less" for="test-build">{t.build}</label>
					<input
						class="words"
						id="test-build"
						name="build"
						autocomplete="off"
						maxlength={LONGEST_BUILD}
						placeholder={t.buildExample}
						bind:value={draft.build}
					/>
				</div>
				<div class="field">
					<label class="less" for="test-link">{t.link}</label>
					<input
						class="words"
						id="test-link"
						name="link"
						inputmode="url"
						autocomplete="off"
						maxlength={LONGEST_LINK}
						placeholder={t.linkExample}
						aria-invalid={is('link')}
						aria-describedby={is('link') ? 'link-error' : undefined}
						bind:value={draft.link}
					/>
					{@render trouble('link', t.wrong.link)}
				</div>
			</fieldset>

			<fieldset>
				<legend class="name">{t.for}</legend>
				<p class="hint">{t.number}</p>
				{#if mayLink}
					<div class="field">
						<label class="less" for="test-task">{t.task}</label>
						<input
							class="words"
							id="test-task"
							name="task"
							autocomplete="off"
							placeholder={i18n.t.tasks.link.example}
							aria-invalid={is('task')}
							aria-describedby={is('task') ? 'task-error' : undefined}
							bind:value={draft.task}
						/>
						{@render trouble('task', t.wrong.task)}
					</div>
				{/if}
				<div class="field">
					<label class="less" for="test-post">{t.post}</label>
					<input
						class="words"
						id="test-post"
						name="post"
						autocomplete="off"
						placeholder={i18n.t.tasks.link.example}
						aria-invalid={is('post')}
						aria-describedby={is('post') ? 'post-error' : undefined}
						bind:value={draft.post}
					/>
					{@render trouble('post', t.wrong.post)}
				</div>
			</fieldset>
		</div>
	</div>

	<div class="rest">
		<fieldset>
			<legend class="name">{i18n.t.tests.asked}</legend>
			<p class="hint">{t.told}</p>
			<div class="ticks">
				{#each TEST_GROUPS as group (group)}
					<label class="tick">
						<input type="checkbox" name="group" value={group} bind:group={draft.groups} />
						{i18n.t.tests.groups[group]}
					</label>
				{/each}
			</div>
			{#if askable.length > 0}
				<!-- It scrolls, with the keyboard too: the boxes in it take the focus. -->
				<div class="ticks people" role="group" aria-label={t.people}>
					{#each askable as one (one.id)}
						<label class="tick">
							<input type="checkbox" name="person" value={one.id} bind:group={draft.people} />
							<span>{one.username} <span class="role">{i18n.t.roles[one.role]}</span></span>
						</label>
					{/each}
				</div>
			{/if}
			<div class="field">
				<label class="less" for="test-others">{t.others}</label>
				<input
					class="words"
					id="test-others"
					name="others"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					placeholder={t.othersExample}
					aria-invalid={is('others') || is('who')}
					aria-describedby={[
						is('others') && 'others-error',
						is('who') && 'who-error',
						'others-hint'
					]
						.filter(Boolean)
						.join(' ')}
					bind:value={draft.others}
				/>
				{@render trouble('others', t.wrong.others(said?.unknown ?? []))}
				{@render trouble('who', t.wrong.who)}
				<p id="others-hint" class="hint">{t.othersHint}</p>
			</div>
		</fieldset>

		<div class="field">
			<label class="name" for="test-due">{t.due}</label>
			<input
				class="words"
				id="test-due"
				name="due"
				type="date"
				aria-invalid={is('due')}
				aria-describedby={is('due') ? 'due-error' : undefined}
				bind:value={draft.due}
			/>
			{@render trouble('due', t.wrong.due)}
		</div>
	</div>

	<div class="end">
		{#if said?.changed}
			<p class="result wrong whole" role="alert" tabindex="-1">
				<IconAlert size={20} aria-hidden="true" />{t.changed}
			</p>
			<div class="theirs">
				<h2>{t.theirs}</h2>
				<p>{start.title}</p>
				<ol>
					{#each start.steps as { text, expect }, place (place)}
						<li>
							{text}
							{#if expect}<span>{i18n.t.tests.expect} {expect}</span>{/if}
						</li>
					{/each}
				</ol>
			</div>
		{:else if said?.failed}
			<p class="result wrong whole" role="alert" tabindex="-1">
				<IconAlert size={20} aria-hidden="true" />{t.failed}
			</p>
		{/if}
		<div class="buttons">
			<button class="button" aria-disabled={busy}>
				{#if busy}<IconLoader class="spin" size={20} aria-hidden="true" />{/if}
				{version ? t.save : t.send}
			</button>
			<a class="text-link" href={cancel}>{i18n.t.tests.cancel}</a>
		</div>
	</div>
</form>

<style>
	/* What to try on the left; who tries it and by when on the right. */
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 360px;
		gap: 32px 48px;
		margin-top: 24px;
		padding: 32px;
		border-radius: var(--radius-card);
		background: var(--surface);
	}

	.what,
	.rest {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}

	fieldset {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.field {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.name {
		padding: 0;
		font-size: 17px;
		line-height: 24px;
		font-weight: 600;
	}

	/* The space of the column does not come after a legend. */
	legend + .hint {
		margin-top: 2px;
	}

	legend + .field {
		margin-top: 10px;
	}

	.two {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 28px 32px;
	}

	input.words {
		height: 50px;
	}

	.less {
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
		color: var(--text-2);
	}

	.hint {
		color: var(--text-3);
		font-size: 15px;
		line-height: 22px;
	}

	.words:hover {
		border-color: var(--border-hover);
	}

	.words:focus {
		border-color: var(--violet);
	}

	.words[aria-invalid='true'] {
		border-color: var(--danger);
	}

	textarea.words {
		min-height: 50px;
		resize: none;
	}

	.steps {
		display: grid;
		gap: 20px;
	}

	.steps li {
		display: grid;
		grid-template-columns: 28px minmax(0, 1fr);
		gap: 12px;
	}

	.steps li:has(.remove) {
		grid-template-columns: 28px minmax(0, 1fr) 44px;
	}

	.place {
		height: 50px;
		display: grid;
		place-items: center start;
		color: var(--violet-text);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.expect {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 12px;
	}

	.expect label {
		padding-block: 13px;
		color: var(--text-2);
		font-size: 15px;
		line-height: 24px;
		font-weight: 600;
	}

	.remove {
		width: 44px;
		height: 50px;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-3);
		cursor: pointer;
	}

	.remove:hover {
		background: var(--surface-2);
		color: var(--text);
	}

	.add {
		align-self: flex-start;
		margin-left: 36px;
	}

	.ticks {
		display: grid;
	}

	.people {
		max-height: 232px;
		overflow-y: auto;
		padding: 4px 12px;
		border: 1px solid var(--field-border);
		border-radius: var(--radius);
		background: var(--field);
	}

	.tick {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		font-size: 16px;
		line-height: 22px;
		cursor: pointer;
	}

	.tick > span {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.role {
		margin-left: 6px;
		color: var(--text-3);
		font-size: 14px;
	}

	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: var(--danger);
		font-size: 15px;
		line-height: 22px;
		font-weight: 600;
	}

	.end {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding-top: 24px;
		border-top: 1px solid var(--divider);
	}

	.whole:focus-visible {
		outline: none;
	}

	.theirs {
		max-width: 720px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 16px;
		line-height: 24px;
	}

	.theirs h2 {
		color: var(--text-2);
		font-size: 15px;
		line-height: 22px;
	}

	.theirs p {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.theirs ol {
		display: grid;
		gap: 8px;
		padding-left: 24px;
		list-style: decimal;
	}

	.theirs li {
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	.theirs span {
		display: block;
		color: var(--text-2);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 20px;
	}

	@media (max-width: 1000px) {
		form {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 700px) {
		form {
			margin-inline: -8px;
			padding: 24px 16px;
		}

		.two {
			grid-template-columns: minmax(0, 1fr);
		}

		.steps li {
			grid-template-columns: 16px minmax(0, 1fr);
			gap: 8px;
		}

		.steps li:has(.remove) {
			grid-template-columns: 16px minmax(0, 1fr) 36px;
		}

		.expect {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}

		.expect label {
			padding-block: 4px 6px;
		}

		.remove {
			width: 36px;
		}

		.add {
			margin-left: 20px;
		}

		.buttons .button {
			width: 100%;
		}
	}
</style>
