import { generateKeyPairSync } from 'node:crypto';
import type { Answered, Asked, WayOut } from '../way-out.ts';

// GitHub on a PC, where the hub never reaches the real one: it says yes to everything, and forgets
// it all when the hub stops. Its issues begin at 101, and two are there already: 7, and 9, which someone
// closes as not planned the first time that the hub looks at it. This file is left out of a built hub.

const PROJECT = 'Aurora-Viewer/Made-Up';

interface Issue {
	number: number;
	title: string;
	body: string;
	state: string;
	state_reason?: string;
	comments: string[];
	labels?: string[];
	/** Why it is closed the next time that the hub looks. */
	soon?: string;
	/** How many people hold it that the hub does not know. */
	assigned?: number;
	assignees?: { id: number; login: string }[];
	/** The changes that close it, as GitHub gives them. */
	pulls?: object[];
}

const there = { title: 'An issue that was there', body: '', state: 'open' };
/** Its issues, for the tests to look at. */
export const pretendIssues = new Map<number, Issue>([
	[7, { ...there, number: 7, comments: [] }],
	[9, { ...there, number: 9, comments: [], soon: 'not_planned' }]
]);

/** The accounts that were linked, by number: each one is the name of someone on the hub. */
export const pretendAccounts = new Map<number, string>();
/** Those that cannot have an issue of the project. */
export const pretendStrangers = new Set<number>();

function accountOf(username: string) {
	const login = username.replace('.', '-');
	const known = [...pretendAccounts].find(([, name]) => name === login)?.[0];
	const id = known ?? 1000 + pretendAccounts.size;
	pretendAccounts.set(id, login);
	return { id, login };
}
const PASS = 'made-up-';

/** Its releases, and the changes each one has. */
export const pretendReleases: {
	tag_name: string;
	draft: boolean;
	prerelease: boolean;
	published_at: string;
	has: string[];
}[] = [];

const answer = (status: number, body?: unknown): Answered => ({
	status,
	headers: {},
	text: body === undefined ? '' : JSON.stringify(body)
});

/** Each way it is asked, and what it answers. */
const ANSWERS: [
	asked: RegExp,
	answer: (found: string[], body: unknown, headers: Asked['headers']) => Answered
][] = [
	[
		/^POST \/login\/oauth\/access_token$/,
		(_, body) => {
			const { code } = body as { code: string };
			// It says no with a good answer, like the real one.
			return answer(200, code ? { access_token: PASS + code } : { error: 'bad_verification_code' });
		}
	],
	[
		/^GET \/user$/,
		(_, __, headers) =>
			answer(200, accountOf((headers?.['authorization'] ?? '').replace(`Bearer ${PASS}`, '')))
	],
	[/^DELETE \/applications\/made-up\/grant$/, () => answer(204)],
	[
		/^GET \/user\/(\d+)$/,
		([, id]) => {
			const login = pretendAccounts.get(Number(id));
			return login ? answer(200, { id: Number(id), login }) : answer(404, { message: 'Not Found' });
		}
	],
	[
		/^(POST|DELETE) \/repos\/Aurora-Viewer\/Made-Up\/issues\/(\d+)\/assignees$/,
		([, method, number], body) => {
			const found = pretendIssues.get(Number(number));
			if (!found) return answer(404, { message: 'Not Found' });
			const { assignees: names } = body as { assignees: string[] };
			const others = (found.assignees ?? []).filter(({ login }) => !names.includes(login));
			const added = [...pretendAccounts]
				.filter(([id, login]) => names.includes(login) && !pretendStrangers.has(id))
				.map(([id, login]) => ({ id, login }));
			found.assignees = method === 'POST' ? [...others, ...added] : others;
			return answer(method === 'POST' ? 201 : 200, found);
		}
	],
	[
		/^POST \/app-manifests\/[^/]+\/conversions$/,
		() =>
			answer(201, {
				id: 1,
				slug: 'aurora-hub-made-up',
				client_id: 'made-up',
				client_secret: 'made up',
				webhook_secret: 'made up',
				pem: generateKeyPairSync('rsa', {
					modulusLength: 2048,
					publicKeyEncoding: { type: 'spki', format: 'pem' },
					privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
				}).privateKey
			})
	],
	[
		/^GET \/app\/installations$/,
		() =>
			answer(200, [
				{
					id: 1,
					html_url: 'https://github.com/organizations/Aurora-Viewer/settings/installations/1',
					account: { login: 'Aurora-Viewer' },
					suspended_at: null
				}
			])
	],
	[
		/^POST \/app\/installations\/1\/access_tokens$/,
		() =>
			answer(201, {
				token: 'made up',
				expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString()
			})
	],
	[
		/^GET \/installation\/repositories\b/,
		() => answer(200, { total_count: 1, repositories: [{ full_name: PROJECT }] })
	],
	[
		/^POST \/graphql$/,
		(_, body) => {
			const asked = (body as { query: string }).query.matchAll(/(i\d+): issue\(number: (\d+)\)/g);
			const found = [...asked].map(([, name = '', number]) => {
				const one = pretendIssues.get(Number(number));
				if (one?.soon) Object.assign(one, { state: 'closed', state_reason: one.soon, soon: '' });
				const read: object | undefined = one && {
					state: one.state.toUpperCase(),
					stateReason: one.state_reason?.toUpperCase() ?? null,
					assignees: {
						totalCount: (one.assigned ?? 0) + (one.assignees?.length ?? 0),
						nodes: (one.assignees ?? []).map(({ id }) => ({ databaseId: id }))
					},
					labels: { nodes: (one.labels ?? []).map((name) => ({ name })) },
					closedByPullRequestsReferences: { nodes: one.pulls ?? [] }
				};
				return [name, read ?? null] as const;
			});
			return answer(200, { data: { repository: Object.fromEntries(found) } });
		}
	],
	[
		/^GET \/repos\/Aurora-Viewer\/Made-Up\/releases\?/,
		() => answer(200, [...pretendReleases].reverse())
	],
	[
		/^GET \/repos\/Aurora-Viewer\/Made-Up\/compare\/(.+)\.\.\.(.+)\?/,
		([, commit = '', tag]) => {
			const release = pretendReleases.find((one) => one.tag_name === tag);
			return release
				? answer(200, { status: release.has.includes(commit) ? 'ahead' : 'diverged' })
				: answer(404, { message: 'Not Found' });
		}
	],
	[
		/^GET \/repos\/Aurora-Viewer\/Made-Up\/issues\?/,
		() => answer(200, [...pretendIssues.values()].reverse())
	],
	[
		/^POST \/repos\/Aurora-Viewer\/Made-Up\/issues$/,
		(_, body) => {
			const number = Math.max(100, ...pretendIssues.keys()) + 1;
			const made = { ...(body as Issue), number, state: 'open', comments: [] };
			pretendIssues.set(number, made);
			console.log(`[GitHub] #${String(number)} ${made.title}\n${made.body}`);
			return answer(201, made);
		}
	],
	[
		/^(GET|PATCH) \/repos\/Aurora-Viewer\/Made-Up\/issues\/(\d+)$/,
		([, , number], body) => {
			const found = pretendIssues.get(Number(number));
			if (!found) return answer(404, { message: 'Not Found' });
			Object.assign(found, body);
			return answer(200, found);
		}
	],
	[
		/^POST \/repos\/Aurora-Viewer\/Made-Up\/issues\/(\d+)\/labels$/,
		([, number], body) => {
			const found = pretendIssues.get(Number(number));
			if (!found) return answer(404, { message: 'Not Found' });
			const { labels } = body as { labels: string[] };
			found.labels = [...new Set([...(found.labels ?? []), ...labels])];
			return answer(200, found.labels);
		}
	],
	[
		/^DELETE \/repos\/Aurora-Viewer\/Made-Up\/issues\/(\d+)\/labels\/(.+)$/,
		([, number, name]) => {
			const found = pretendIssues.get(Number(number));
			if (!found?.labels?.includes(name ?? '')) return answer(404, { message: 'Not Found' });
			found.labels = found.labels.filter((one) => one !== name);
			return answer(200, found.labels);
		}
	],
	[
		/^POST \/repos\/Aurora-Viewer\/Made-Up\/issues\/(\d+)\/comments$/,
		([, number], body) => {
			pretendIssues.get(Number(number))?.comments.push((body as { body: string }).body);
			return answer(201, {});
		}
	]
];

export const pretendGitHub: WayOut = (_, { method, path, body, headers }) => {
	const asked = `${method} ${path}`;
	for (const [known, say] of ANSWERS) {
		const found = known.exec(asked);
		if (found) return Promise.resolve(say(found, body ? JSON.parse(body) : undefined, headers));
	}
	return Promise.resolve(answer(404, { message: 'Not Found' }));
};
