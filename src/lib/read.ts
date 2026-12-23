import { resolve } from '$app/paths';
import { invalidate } from '$app/navigation';
import { BELL } from './bell.ts';

/**
 * Tells the hub what this person has read: one post, one private request, their pull requests, one
 * task, one test, one post of the wall of the team, or everything. Gives when they had read everything
 * before, for Undo. Nothing when it did not work: the bell stays as it was.
 */
export async function tellRead(what: {
	post?: number;
	request?: number;
	pulls?: true;
	feed?: number;
	task?: number;
	test?: number;
	at: Date | null;
}): Promise<{ before: Date | null } | undefined> {
	const body = new URLSearchParams({ at: what.at?.toISOString() ?? '' });
	if (what.post) body.set('post', String(what.post));
	if (what.pulls) body.set('pulls', 'yes');
	if (what.request) body.set('request', String(what.request));
	if (what.feed) body.set('feed', String(what.feed));
	if (what.task) body.set('task', String(what.task));
	if (what.test) body.set('test', String(what.test));
	try {
		const response = await fetch(resolve('/notifications'), { method: 'POST', body });
		if (!response.ok) return undefined;
		const { before } = (await response.json()) as { before: string | null };
		await invalidate(BELL);
		return { before: before === null ? null : new Date(before) };
	} catch {
		return undefined;
	}
}
