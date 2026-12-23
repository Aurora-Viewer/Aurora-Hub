import { TEAM_ZONE, clockAt, instantOf, plusDays, weekdayOf } from '../../days.ts';

// What the made-up GitHub says of the pull requests, for a PC and the tests: always lately, with more
// of them than one page shows. This file is left out of a built hub.

const PROJECT = 'https://github.com/Aurora-Viewer/Made-Up';
const HOUR = 60 * 60 * 1000;

const PEOPLE = ['kai-lumen', 'orin-moss', 'sora-finch', 'ember-lake', null];
const MERGED = [
	'Keep the camera still while the mini-map opens',
	'Draw hair without flicker behind glass',
	'Say why a texture could not be saved',
	'Load the inventory twice as fast on a slow disk',
	'Remember the size of the chat window',
	'Do not lose the last line typed when a teleport starts',
	'Show the owner of an object in its menu',
	'Fix a crash when the sound card is taken away'
];
const REVIEW = [
	'Sort the friends by who came last',
	'Bigger text in the chat, from Preferences',
	'A calmer water surface far from the shore',
	'Find a landmark by a part of its name',
	'Let the snapshot window follow the shape of the screen',
	'Fewer steps to wear a whole outfit'
];

/** So many, the newest first, some hours apart. */
const some = (titles: string[], count: number, from: number, apart: number, now: Date) =>
	Array.from({ length: count }, (_, index) => {
		const login = PEOPLE[index % PEOPLE.length];
		const turn = Math.floor(index / titles.length);
		const at = new Date(now.getTime() - (index + 0.5) * apart * HOUR).toISOString();
		const number = from - index;
		return {
			number,
			title: `${titles[index % titles.length] ?? ''}${turn ? `, part ${String(turn + 1)}` : ''}`,
			url: `${PROJECT}/pull/${String(number)}`,
			createdAt: at,
			mergedAt: at,
			author: login ? { login } : null
		};
	});

/** An answer to src/lib/server/github/changes.ts, or nothing when something else was asked. */
export function pretendChanges(body: unknown, now = new Date()): object | undefined {
	if (!(body as { query: string }).query.includes('latestRelease')) return undefined;
	// The last release came out on a Thursday, as the made-up calendar says.
	const next = plusDays(clockAt(now, TEAM_ZONE).day, 2);
	const thursday = plusDays(next, ((4 - weekdayOf(next) + 7) % 7) - 14);
	const at = instantOf(thursday, '21:00', TEAM_ZONE);
	const released = {
		tagName: 'v1.4',
		url: `${PROJECT}/releases/tag/v1.4`,
		publishedAt: at.toISOString()
	};
	const beta = {
		tagName: 'v1.5-beta.1',
		url: `${PROJECT}/releases/tag/v1.5-beta.1`,
		publishedAt: new Date(Math.max(at.getTime() + HOUR, now.getTime() - 30 * HOUR)).toISOString(),
		isDraft: false,
		isPrerelease: true
	};
	const merged = some(MERGED, 90, 890, 3, now).filter(({ mergedAt }) => new Date(mergedAt) > at);
	return {
		data: {
			repository: { latestRelease: released, releases: { nodes: [beta] } },
			merged: { issueCount: merged.length, nodes: merged },
			review: { issueCount: 213, nodes: some(REVIEW, 100, 900, 5, now) }
		}
	};
}
