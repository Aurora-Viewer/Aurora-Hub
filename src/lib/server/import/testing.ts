import sharp from 'sharp';
import type { BroughtArticle, BroughtComment, BroughtPost } from '../../import.ts';
import { rightsOf, type Role } from '../../roles.ts';
import type { Database } from '../db/index.ts';
import { person, setting } from '../db/schema.ts';

// What the tests of the import share: made-up posts of the boards before the hub, and a hub that is
// open or in maintenance.

/** Noon tomorrow, UTC: always after what the tests write at the real time. */
export const NOW = new Date(new Date().setUTCHours(36, 0, 0, 0));
export const later = (more: number) => new Date(NOW.getTime() + more);
export const PROJECT = 'Aurora-Viewer/Made-Up';

let turn = 5000;

/** A post of its own at each call, unless it says its number. */
export function aPost(more: Partial<BroughtPost> = {}): BroughtPost {
	const number = more.number ?? ++turn;
	return {
		source: 'fider',
		number,
		kind: 'idea',
		status: 'new',
		title: `Lantern ${String(number)}`,
		body: 'It would light the way.',
		at: '2026-10-05T08:30:00.000Z',
		votes: 4,
		team: false,
		pictures: [],
		comments: [],
		...more
	};
}

export function aComment(more: Partial<BroughtComment> = {}): BroughtComment {
	return {
		number: more.number ?? ++turn,
		at: '2026-10-06T09:00:00.000Z',
		body: 'Yes please.',
		team: false,
		pictures: [],
		...more
	};
}

export function anArticle(more: Partial<BroughtArticle> = {}): BroughtArticle {
	const slug = more.slug ?? `2026-10-05-lantern-${String(++turn)}`;
	return {
		slug,
		kind: 'blog',
		at: '2026-10-05T12:00:00.000Z',
		free: true,
		cover: { file: 'blog-cover.webp', says: 'A lantern' },
		texts: [
			{
				language: 'en',
				title: 'Lanterns',
				summary: 'They light the way.',
				body: 'Look:\n\n![A lamp](picture:blog-lamp.webp)\n\nThat is all.'
			}
		],
		pictures: ['blog-lamp.webp'],
		...more
	};
}

export async function closeHub(db: Database, closed = true): Promise<void> {
	const value = closed ? '1' : '0';
	await db
		.insert(setting)
		.values({ name: 'read-only', value })
		.onConflictDoUpdate({ target: setting.name, set: { value } });
}

export async function newPerson(db: Database, role: Role = 'resident') {
	const [one] = await db
		.insert(person)
		.values({ username: `person${String(++turn)}.test`, role })
		.returning({ id: person.id });
	if (!one) throw new Error('Nobody came');
	return { id: one.id, role, rights: rightsOf(role) };
}

/** A small picture that is one. */
export async function drawPicture(color = '#8b5cf6'): Promise<Uint8Array> {
	const drawn = sharp({ create: { width: 6, height: 4, channels: 3, background: color } });
	return new Uint8Array(await drawn.webp().toBuffer());
}
