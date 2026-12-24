import { generateKeyPairSync } from 'node:crypto';
import type { Answered, Asked, WayOut } from '../way-out.ts';
import { pretendChanges } from './pretend-changes.ts';

// GitHub on a PC, where the hub never reaches the real one: it says yes to everything, and forgets
// it all when the hub stops. Its issues begin at 101, and two are there already: 7, and 9, which someone
// closes as not planned the first time that the hub looks at it. This file is left out of a built hub.

const PROJECT = 'Aurora-Viewer/Made-Up';

interface Issue {
	number: number;
	/** The issue it is a part of. */
	parent?: number | undefined;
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

interface Pull {
	number: number;
	title: string;
	body?: string;
	/** The account of its author. */
	by: number;
	state: 'OPEN' | 'CLOSED' | 'MERGED';
	endedAt: string | null;
	draft: boolean;
	queued: boolean;
	mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
	head: string;
	labels: string[];
	first: boolean;
	files: string[];
	checks: { __typename: 'CheckRun'; conclusion: string | null; isRequired: boolean }[];
	reviews: {
		state: string;
		body: string;
		submittedAt: string;
		commit: { oid: string };
		by: number;
	}[];
}

/** Its pull requests. Each account that is linked comes with three. */
export const pretendPulls = new Map<number, Pull>();

const check = (conclusion: string | null) =>
	({ __typename: 'CheckRun', conclusion, isRequired: true }) as const;

export function pretendPull(by: number, some: Partial<Pull> = {}): Pull {
	const number = Math.max(500, ...pretendPulls.keys()) + 1;
	const made: Pull = {
		number,
		title: 'Keep the camera where it was after a teleport',
		by,
		state: 'OPEN',
		endedAt: null,
		draft: false,
		queued: false,
		mergeable: 'MERGEABLE',
		head: `commit-${String(number)}-1`,
		labels: ['fix'],
		first: false,
		files: ['crates/viewer/src/camera.rs'],
		checks: [check('SUCCESS')],
		reviews: [],
		...some
	};
	pretendPulls.set(made.number, made);
	return made;
}

const MERGED = { state: 'MERGED', endedAt: '2026-12-20T18:00:00Z' } as const;
// Two that are merged, to write a test from: one says how to test it, the other one has nothing to say.
pretendPull(7, {
	...MERGED,
	number: 41,
	title: 'fix(ui): keep the names of the mini-map apart',
	body: `Closes #12

## What it is for
The names on the mini-map no longer cover each other.

## How to test
<!-- Numbered steps, each one followed by a line that starts with "Expect:". -->
1. Go to a busy place and open the **mini-map** (Ctrl+Shift+M).
   Expect: every name can be read.
2. Zoom in with the wheel, then out again.
   Expect: the names move apart, and none of them jumps.
3. Point at a dot.
   Expected: the name of that person shows, with how far away they are.

## Tests
check.ps1 is green.
`
});
pretendPull(7, {
	...MERGED,
	number: 42,
	title: 'chore(tooling): build the viewer with fewer steps',
	body: '## How to test\nNot applicable.\n'
});

/** When each thing moved, as GitHub says it: to the second. Anyone here changes them as they like. */
const moves = new Map<string, { as: string; at: string }>();
function movedAt(name: string, one: object): string {
	const as = JSON.stringify(one);
	const had = moves.get(name);
	if (had?.as === as) return had.at;
	const at = new Date().toISOString().replace(/\.\d+/, '');
	moves.set(name, { as, at });
	return at;
}

/** A pull request does not move there when its checks end, nor when another one brings a conflict. */
const pullMovedAt = (one: Pull) =>
	movedAt(`pull request ${String(one.number)}`, { ...one, checks: [], mergeable: '', queued: '' });

const newest = <T extends { updatedAt: string }>(all: T[], most: number): T[] =>
	all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, most);

const issueMovedAt = (one: Issue) => movedAt(`issue ${String(one.number)}`, { ...one, pulls: [] });

/** What moved lately. An issue does not move there when the changes that close it do. */
const lately = () => ({
	issues: {
		nodes: newest(
			[...pretendIssues.values()].map((one) => ({
				number: one.number,
				updatedAt: issueMovedAt(one)
			})),
			100
		)
	},
	pullRequests: {
		nodes: newest(
			[...pretendIssues.values()].flatMap(({ number, pulls = [] }) =>
				pulls.map((one, index) => ({
					updatedAt: movedAt(`change ${String(index)} of ${String(number)}`, one),
					closingIssuesReferences: { nodes: [{ number }] }
				}))
			),
			50
		)
	}
});

const authorOf = (id: number) => ({ login: pretendAccounts.get(id) ?? 'someone', databaseId: id });

/** What GitHub tells of one. */
const seen = (one: Pull) => ({
	number: one.number,
	title: one.title,
	body: one.body ?? '',
	state: one.state,
	isDraft: one.draft,
	isInMergeQueue: one.queued,
	mergeable: one.mergeable,
	headRefOid: one.head,
	authorAssociation: one.first ? 'FIRST_TIME_CONTRIBUTOR' : 'CONTRIBUTOR',
	additions: 1240,
	deletions: 86,
	changedFiles: one.files.length,
	mergedAt: one.state === 'MERGED' ? one.endedAt : null,
	closedAt: one.endedAt,
	author: authorOf(one.by),
	labels: { nodes: one.labels.map((name) => ({ name })) },
	commits: {
		nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: one.checks } } } }]
	},
	latestOpinionatedReviews: {
		nodes: [...new Map(one.reviews.map((review) => [review.by, review])).values()]
			.filter(({ state }) => state !== 'COMMENTED')
			.map(({ by, ...review }) => ({ ...review, author: authorOf(by) }))
	}
});

const OWNERS = '/.github/ @Aurora-Viewer/founders\n/LICENSE @Aurora-Viewer/founders\n';

function accountOf(username: string) {
	const login = username.replace('.', '-');
	const known = [...pretendAccounts].find(([, name]) => name === login)?.[0];
	const id = known ?? 1000 + pretendAccounts.size;
	pretendAccounts.set(id, login);
	if (known === undefined) {
		pretendPull(id, { first: true });
		pretendPull(id, {
			title: 'Open the inventory twice as fast',
			labels: ['performance'],
			checks: [check('FAILURE'), check('SUCCESS')]
		});
		pretendPull(id, {
			title: 'Build the viewer on one more system',
			labels: ['maintenance'],
			files: ['.github/workflows/build.yml', 'README.md']
		});
	}
	return { id, login };
}
const PASS = 'made-up-';
/** Whose pass came with it. */
const whose = (headers: Asked['headers']) =>
	accountOf((headers?.['authorization'] ?? '').replace(`Bearer ${PASS}`, ''));

/** Its releases, and the changes each one has. */
export const pretendReleases: {
	tag_name: string;
	draft: boolean;
	prerelease: boolean;
	published_at: string;
	has: string[];
}[] = [];

/** An issue as it answers it, with the number that no page shows. */
const idOf = (number: number) => 9_000_000 + number;
const told = (one: Issue) => ({ ...one, id: idOf(one.number) });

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
			const { code, refresh_token: next } = body as { code?: string; refresh_token?: string };
			const pass = next ?? (code && PASS + code);
			// It says no with a good answer, like the real one.
			if (!pass) return answer(200, { error: 'bad_verification_code' });
			return answer(200, { access_token: pass, expires_in: 28_800, refresh_token: pass });
		}
	],
	[/^GET \/user$/, (_, __, headers) => answer(200, whose(headers))],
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
			const changes = pretendChanges(body);
			if (changes) return answer(200, changes);
			const { query } = body as { query: string };
			const issues = query.matchAll(/(i\d+): issue\(number: (\d+)\)/g);
			const pulls = query.matchAll(/(p\d+): pullRequest\(number: (\d+)\)/g);
			const files = query.matchAll(/(o\d+): object\(expression: "HEAD:([^"]+)"\)/g);
			const list = query.includes('pullRequests(states: OPEN') && {
				pullRequests: {
					nodes: [...pretendPulls.values()]
						.filter(({ state }) => state === 'OPEN')
						.map((one) => ({
							number: one.number,
							updatedAt: pullMovedAt(one),
							isInMergeQueue: one.queued,
							mergeable: one.mergeable,
							author: authorOf(one.by)
						})),
					pageInfo: { hasNextPage: false, endCursor: null }
				}
			};
			const found = [...issues].map(([, name = '', number]) => {
				const one = pretendIssues.get(Number(number));
				if (one?.soon) Object.assign(one, { state: 'closed', state_reason: one.soon, soon: '' });
				const read: object | undefined = one && {
					updatedAt: issueMovedAt(one),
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
			const others = [
				...[...pulls].map(([, name = '', number]) => {
					const one = pretendPulls.get(Number(number));
					return [name, one ? seen(one) : null] as const;
				}),
				...[...files].map(([, name = '', path]) => {
					const isThere = path === '.github/CODEOWNERS';
					return [name, isThere ? { oid: 'owners', text: OWNERS } : null] as const;
				})
			];
			const repository = {
				...Object.fromEntries([...found, ...others]),
				...list,
				...(query.includes('closingIssuesReferences') && lately())
			};
			return answer(200, { data: { repository } });
		}
	],
	[
		/^GET \/repos\/Aurora-Viewer\/Made-Up\/pulls\/(\d+)\/files\?per_page=(\d+)&page=(\d+)$/,
		([, number, most, page]) => {
			const files = pretendPulls.get(Number(number))?.files ?? [];
			const from = Number(most) * (Number(page) - 1);
			return answer(
				200,
				files.slice(from, from + Number(most)).map((filename) => ({ filename }))
			);
		}
	],
	[
		/^POST \/repos\/Aurora-Viewer\/Made-Up\/pulls\/(\d+)\/reviews$/,
		([, number], body, headers) => {
			const found = pretendPulls.get(Number(number));
			if (!found) return answer(404, { message: 'Not Found' });
			const { id: by } = whose(headers);
			const said = body as { commit_id: string; event: string; body?: string };
			// Nobody approves their own.
			if (by === found.by && said.event !== 'COMMENT') {
				return answer(422, { message: 'Can not approve your own pull request' });
			}
			const state = { APPROVE: 'APPROVED', REQUEST_CHANGES: 'CHANGES_REQUESTED' }[said.event];
			const review = {
				state: state ?? 'COMMENTED',
				body: said.body ?? '',
				submittedAt: new Date().toISOString(),
				commit: { oid: said.commit_id },
				by
			};
			found.reviews.push(review);
			return answer(200, { id: 1, state: review.state, submitted_at: review.submittedAt });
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
			return answer(201, told(made));
		}
	],
	[
		/^(GET|PATCH) \/repos\/Aurora-Viewer\/Made-Up\/issues\/(\d+)$/,
		([, , number], body) => {
			const found = pretendIssues.get(Number(number));
			if (!found) return answer(404, { message: 'Not Found' });
			Object.assign(found, body);
			return answer(200, told(found));
		}
	],
	[
		/^(POST|DELETE) \/repos\/Aurora-Viewer\/Made-Up\/issues\/(\d+)\/sub_issues?$/,
		([, method, number], body) => {
			const asked = body as { sub_issue_id: number; replace_parent?: boolean };
			const above = pretendIssues.get(Number(number));
			const its = [...pretendIssues.values()].find(
				(one) => idOf(one.number) === asked.sub_issue_id
			);
			if (!above || !its) return answer(404, { message: 'Not Found' });
			if (method === 'DELETE') {
				if (its.parent !== above.number) return answer(404, { message: 'Not Found' });
				its.parent = undefined;
				return answer(200, told(above));
			}
			if (its.parent && !asked.replace_parent) {
				return answer(422, { message: 'Sub issue may only have one parent' });
			}
			its.parent = above.number;
			return answer(201, told(above));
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
