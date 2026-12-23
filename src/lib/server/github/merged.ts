import { readTitle } from '../../address.ts';
import { readHowToTest, readPullTitle, type HowToTest } from '../../how-to-test.ts';
import type { Database } from '../db/index.ts';
import { SiteAway } from '../way-out.ts';
import { GitHubRefused } from './app.ts';
import { askAbout } from './ask.ts';
import { readConnection, type Means } from './connection.ts';

// A merged pull request, read once to write a test from it (docs/SPEC.md, section 7.6). Nothing of it is
// kept, and nothing is written on GitHub.

export interface Merged extends HowToTest {
	number: number;
	title: string;
}

/** Nobody has it there; it is not merged yet; or GitHub does not answer. */
export type NotMerged = 'none' | 'open' | 'away';

/** The number of a pull request of this project, typed alone or in its address. */
export function readPullNumber(text: string, project: string): number | undefined {
	const typed = text.trim();
	const inAddress = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i.exec(
		typed
	);
	if (inAddress && inAddress[1]?.toLowerCase() !== project.toLowerCase()) return undefined;
	const number = inAddress?.[2] ?? /^#?(\d+)$/.exec(typed)?.[1] ?? '';
	return /^[1-9]\d{0,8}$/.test(number) ? Number(number) : undefined;
}

export async function readMerged(
	db: Database,
	means: Means,
	text: string
): Promise<Merged | NotMerged> {
	const connection = await readConnection(db, means);
	if (!connection?.place) return 'away';
	const there = { ...connection, place: connection.place };
	const number = readPullNumber(text, there.place.project);
	if (!number) return 'none';
	const name = `p${String(number)}`;
	try {
		const { [name]: found } = await askAbout<
			Record<string, { title: string; state: string; body: string } | null>
		>(there, `${name}: pullRequest(number: ${String(number)}) { title state body }`);
		if (!found) return 'none';
		if (found.state !== 'MERGED') return 'open';
		return { number, title: readTitle(readPullTitle(found.title)), ...readHowToTest(found.body) };
	} catch (reason) {
		if (reason instanceof SiteAway || reason instanceof GitHubRefused) return 'away';
		throw reason;
	}
}
