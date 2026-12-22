import { tick } from 'svelte';
import { goto } from '$app/navigation';
import { profileAddress, type Ask } from '#lib/address.ts';

/** "Cancel": the settings without their question. The link that asked for it, "ask-…", is back. */
export async function leave(about: Ask, all: boolean): Promise<void> {
	await goto(profileAddress('settings', { all }), { replace: true, reset: false });
	await tick();
	document.getElementById(`ask-${about}`)?.focus();
}
