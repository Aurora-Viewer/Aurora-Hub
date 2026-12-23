import { fail, type RequestEvent } from '@sveltejs/kit';
import { readNumbers } from '#lib/address.ts';
import { readBlocking, type BlockAnswer } from '#lib/blocks.ts';
import { typed } from '#lib/form.ts';
import {
	blockAgain,
	blockWriter,
	readBlocks,
	readToBlock,
	unblock,
	type Wrote
} from '#lib/server/blocks.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

// Who is blocked, and the question about whoever wrote something (docs/SPEC.md, section 7.1). The
// address says what they wrote, never who they are.

function readWrote({ url: { searchParams } }: RequestEvent): Wrote | undefined {
	const read = (name: string) => readNumbers(searchParams.get(name) ?? '')[0];
	const [post, comment] = [read('post'), read('comment')];
	if (comment) return { comment };
	return post ? { post } : undefined;
}

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'moderation');
	const wrote = readWrote(event);
	const db = await database();
	const now = new Date();
	const [blocks, asked] = await Promise.all([
		readBlocks(db, now),
		wrote && readToBlock(db, person, wrote, now)
	]);
	return {
		blocks,
		/** Whom to block, or that they cannot be. */
		asked: wrote && (asked ?? ('gone' as const)),
		now
	};
};

const did = (answer: BlockAnswer): BlockAnswer => answer;
const refuse = (status: number, answer: BlockAnswer) => fail(status, answer);
const readId = async ({ request }: RequestEvent) =>
	readNumbers(typed(await request.formData(), 'id'))[0] ?? 0;

export const actions: Actions = {
	block: async (event) => {
		const person = allowed(event, 'moderation');
		const wrote = readWrote(event);
		const form = await event.request.formData();
		const sent = {
			fault: typed(form, 'fault'),
			words: typed(form, 'words'),
			days: typed(form, 'days')
		};
		const read = readBlocking(sent.fault, sent.words, sent.days);
		if ('why' in read) return refuse(400, { ...read, sent });
		const done = wrote ? await blockWriter(await database(), person, wrote, read) : 'gone';
		return typeof done === 'string' ? refuse(409, { why: done }) : did({ blocked: done });
	},

	unblock: async (event) => {
		const person = allowed(event, 'moderation');
		const done = await unblock(await database(), person, await readId(event));
		return done ? did({ unblocked: done }) : refuse(409, { why: 'late' });
	},

	again: async (event) => {
		const person = allowed(event, 'moderation');
		const done = await blockAgain(await database(), person, await readId(event));
		return done ? did({ again: done }) : refuse(409, { why: 'late' });
	}
};
