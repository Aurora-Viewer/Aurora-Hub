<script lang="ts">
	import IconAlert from '@tabler/icons-svelte/icons/alert-circle';
	import IconDone from '@tabler/icons-svelte/icons/circle-check';
	import IconUpload from '@tabler/icons-svelte/icons/photo-up';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import SettingRow from '#lib/components/SettingRow.svelte';
	import { getI18n } from '#lib/i18n/context.ts';
	import type { SettingsAnswer } from '#lib/profile.ts';
	import { PICTURE_TYPES, shrink } from '#lib/writing/shrink.ts';

	interface Props {
		photo: string | null;
		answer: SettingsAnswer | undefined;
		/** What a form of the settings does once it is sent. */
		send: (then?: () => void) => SubmitFunction;
	}
	let { photo, answer, send }: Props = $props();
	const i18n = getI18n();
	const t = $derived(i18n.t.profile.photo);

	let form = $state<HTMLFormElement>();
	let field = $state<HTMLInputElement>();
	let button = $state<HTMLButtonElement>();
	let ready: File | undefined;
	let busy = $state(false);
	/** One that this browser cannot read. */
	let unread = $state('');

	async function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const [file] = event.currentTarget.files ?? [];
		event.currentTarget.value = '';
		if (!file) return;
		busy = true;
		unread = '';
		ready = await shrink(file);
		if (ready) form?.requestSubmit();
		else {
			busy = false;
			unread = file.name;
		}
	}
	const upload: SubmitFunction = (input) => {
		if (ready) input.formData.set('photo', ready);
		return send(() => (busy = false))(input);
	};
	/** The button that was pressed may be gone. */
	const back = () => button?.focus();

	const said = $derived.by(() => {
		if (!answer || !('did' in answer) || unread) return undefined;
		if (answer.did === 'photo') return t.updated;
		if (answer.did === 'no-photo') return t.removed;
		return answer.did === 'photo-back' ? t.isBack : undefined;
	});
	const before = $derived(answer && 'before' in answer ? answer.before : undefined);
	const wrong = $derived.by(() => {
		if (unread) return i18n.t.editor.wrongPicture(unread);
		if (!answer || !('why' in answer)) return undefined;
		if (answer.why === 'picture') return i18n.t.editor.wrongPicture(answer.name);
		if (answer.why === 'too-many') return t.tooMany(answer.minutes);
		if (answer.why === 'blocked') return i18n.t.blocks.stopped;
		return answer.why === 'photo-gone' ? t.gone : undefined;
	});
</script>

<SettingRow id="photo" title={t.title} hint={t.hint}>
	{#snippet control()}
		{#if photo}
			<form method="POST" action="?/removePhoto" use:enhance={send(back)}>
				<button class="text-link">{t.remove}</button>
			</form>
		{/if}
		{#if !page.data.blocked}
			<form
				bind:this={form}
				method="POST"
				action="?/photo"
				enctype="multipart/form-data"
				use:enhance={upload}
			>
				<button
					bind:this={button}
					type="button"
					class="button quiet"
					aria-disabled={busy}
					aria-describedby="photo-hint"
					onclick={() => {
						if (!busy) field?.click();
					}}
				>
					<IconUpload size={20} aria-hidden="true" />{busy ? t.sending : t.upload}
				</button>
				<input bind:this={field} type="file" accept={PICTURE_TYPES} hidden onchange={choose} />
				<noscript>
					<input type="file" name="photo" accept={PICTURE_TYPES} aria-label={t.title} />
					<button class="button quiet">{t.send}</button>
				</noscript>
			</form>
		{/if}
	{/snippet}

	<div class="result" role="status">
		{#if said}
			<p><IconDone size={20} aria-hidden="true" />{said}</p>
			{#if before !== undefined && !page.data.blocked}
				<form method="POST" action="?/photoBack" use:enhance={send(back)}>
					<input type="hidden" name="before" value={before ?? ''} />
					<button class="text-link">{t.undo}</button>
				</form>
			{/if}
		{/if}
	</div>
	{#if wrong}
		<p class="result wrong" role="alert"><IconAlert size={20} aria-hidden="true" />{wrong}</p>
	{/if}
</SettingRow>
