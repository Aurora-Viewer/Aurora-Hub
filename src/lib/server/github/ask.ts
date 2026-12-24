import { SiteAway } from '../way-out.ts';
import type { Place } from './app.ts';
import type { Connection } from './connection.ts';

/** The hub's app, once a founder chose its project. */
export type There = Connection & { place: Place };

/**
 * Asks GitHub about its project, in GraphQL: many things in one question. "about" is what stands
 * between the braces of "repository".
 */
export async function askAbout<T extends object>(
	{ app, place }: There,
	about: string,
	some: Record<string, unknown> = {},
	declared = ''
): Promise<T> {
	const [owner = '', name = ''] = place.project.split('/');
	const query = `query($owner: String!, $name: String!${declared}) {
		repository(owner: $owner, name: $name) { ${about} }
	}`;
	const variables = { owner, name, ...some };
	const { data, errors } = (await app.ask(place.installation, 'POST', '/graphql', {
		query,
		variables
	})) as { data?: { repository?: T }; errors?: { message: string }[] };
	// When it asks too much, it says so with a good answer.
	if (!data?.repository) throw new SiteAway(`GitHub said: ${errors?.[0]?.message ?? 'nothing'}`);
	return data.repository;
}

const MINUTE = 60 * 1000;

/**
 * Whether what GitHub said of something is worth remembering. It says when it moved to the second, by
 * its own clock: what moved just now can move again, and look as if it had not.
 */
export const isSettled = (movedAt: string, now: Date): boolean =>
	now.getTime() - Date.parse(movedAt) > MINUTE;

/** Some of a list, a few at a time. */
export function* inParts<T>(all: T[], atOnce: number): Generator<T[]> {
	for (let from = 0; from < all.length; from += atOnce) yield all.slice(from, from + atOnce);
}
