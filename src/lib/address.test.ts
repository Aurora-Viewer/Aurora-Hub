import { describe, expect, it, vi } from 'vitest';
import { COMMENTS_SHOWN, LONGEST_TITLE } from './board.ts';

vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
const {
	contactAddress,
	feedAddress,
	inboxAddress,
	moderationAddress,
	postAddress,
	postingAction,
	postingAddress,
	readHiding,
	readNumbers,
	readPostAddress,
	readPostNumber,
	readPosting,
	readReason,
	readReturn,
	readsEnglish,
	readTaskNumber,
	readTitle,
	repliesAddress,
	requestsAddress,
	signInAddress,
	signInFor,
	signInToPost
} = await import('./address.ts');

const HUB = 'https://hub.example';

describe('coming back after signing in', () => {
	it('goes to the page someone came from, with its search', () => {
		const address = signInAddress('/ideas?q=grey screen', 'vote');
		const params = new URL(address, HUB).searchParams;
		expect(params.get('why')).toBe('vote');
		expect(readReturn(params.get('to'), HUB)).toBe('/ideas?q=grey%20screen');
	});

	it.each([
		'https://elsewhere.example/',
		'//elsewhere.example/',
		'/\\elsewhere.example/',
		'/\t/elsewhere.example/',
		'javascript:alert(1)',
		'problems',
		'',
		null
	])('never leaves the hub (%j)', (to) => {
		expect(readReturn(to, HUB)).toBe('/');
	});

	it('does not come back to the sign-in page itself', () => {
		expect(readReturn('/sign-in?to=/sign-in', HUB)).toBe('/');
		expect(readReturn('/sign-out', HUB)).toBe('/');
	});
});

it('knows the page of a post', () => {
	expect(readPostAddress('/ideas/12')).toEqual({ board: 'ideas', id: 12 });
	for (const other of ['/', '/ideas', '/ideas/0', '/ideas/12/edit', '/help/12', '/ideas/12?q=a']) {
		expect(readPostAddress(other)).toBeUndefined();
	}
});

describe('a post’s page', () => {
	it('is in its own list, with the comments asked for', () => {
		expect(postAddress({ id: 14, kind: 'idea' })).toBe('ideas/14');
		expect(postAddress({ id: 14, kind: 'problem' }, 60)).toBe('problems/14?comments=60');
	});

	it('asks a moderator about the post, or one of its comments', () => {
		const post = { id: 14, kind: 'problem' } as const;
		expect(postAddress(post, COMMENTS_SHOWN, 'post')).toBe('problems/14?hide=post');
		expect(postAddress(post, 60, 7)).toBe('problems/14?comments=60&hide=7');
		expect(postAddress(post, 60, undefined, true)).toBe('problems/14?english=yes&comments=60');
		expect(readsEnglish(new URLSearchParams('english=yes'))).toBe(true);
		expect(readsEnglish(new URLSearchParams())).toBe(false);
		const read = (hide: string) => readHiding(new URLSearchParams({ hide }));
		expect([read('post'), read('7')]).toEqual(['post', 7]);
		expect([read(''), read('all'), read('-7'), read('7e3')]).toEqual(Array(4).fill(undefined));
	});

	it.each(['vote', 'follow', 'comment'] as const)('is come back to, to %s', (why) => {
		const params = new URL(signInFor({ id: 14, kind: 'problem' }, why), HUB).searchParams;
		expect(readReason(params.get('why'))).toBe(why);
		expect(readPostAddress(readReturn(params.get('to'), HUB))).toEqual({
			board: 'problems',
			id: 14
		});
	});

	it('does nothing for a reason it does not know', () => {
		expect(readReason('delete')).toBeUndefined();
		expect(readReason(null)).toBeUndefined();
	});
});

describe('posting', () => {
	const read = (address: string) => readPosting(new URL(address, HUB).searchParams);
	const posting = { kind: 'idea', title: 'Tea & cakes = joy?', step: 2, not: [12, 7] } as const;

	it('is all in the address', () => {
		expect(postingAddress({})).toBe('/post');
		expect(read('/post')).toEqual({ kind: 'problem', title: '', step: 1, not: [] });
		expect(read(postingAddress({ ...posting, not: [12, 7] }))).toEqual(posting);
		expect(read(`/post${postingAction('create', { ...posting, not: [12, 7] })}`)).toEqual(posting);
	});

	it('knows the test that failed', () => {
		const failed = { ...posting, not: [], test: 12 };
		expect(read(postingAddress(failed))).toEqual(failed);
		expect(read('/post?test=evil')).toMatchObject({ test: undefined });
	});

	it('is found again after signing in', () => {
		const params = new URL(signInToPost({ ...posting, not: [12, 7] }), HUB).searchParams;
		expect(readReason(params.get('why'))).toBe('post');
		expect(read(readReturn(params.get('to'), HUB))).toEqual(posting);
	});

	it('reads anything typed in the address', () => {
		expect(read('/post?kind=secret&step=9&not=x&not=5&not=5.0.-1.6')).toEqual({
			kind: 'problem',
			title: '',
			step: 1,
			not: [5, 6]
		});
	});

	it('has a title of one line', () => {
		expect(readTitle('  Two\n\tlines \u0000 ')).toBe('Two lines');
		expect(readTitle('a'.repeat(500))).toHaveLength(LONGEST_TITLE);
		expect(readTitle(null)).toBe('');
	});

	it('remembers the last posts that were different, and not too many', () => {
		const many = Array.from({ length: 50 }, (_, index) => index + 1);
		expect(readNumbers(many.join('.'))).toEqual(many.slice(-20));
	});
});

describe('writing to the team', () => {
	it('has an address with what is known already', () => {
		expect(contactAddress()).toBe('/contact');
		expect(contactAddress({ topic: 'account', subject: 'Two PCs?' })).toBe(
			'/contact?topic=account&subject=Two+PCs%3F'
		);
	});

	it('has an address for each request, and keeps what was searched', () => {
		expect(requestsAddress()).toBe('/requests');
		expect(requestsAddress(7)).toBe('requests/7');
		expect(inboxAddress()).toBe('inbox');
		expect(inboxAddress({ show: 'mine', text: 'two pcs' }, 7)).toBe('inbox/7?q=two+pcs&show=mine');
		expect(repliesAddress('new')).toBe('/inbox/replies?edit=new');
	});
});

describe('the wall of the team', () => {
	it('has an address for each post on it, and for what is open', () => {
		expect(feedAddress()).toBe('/feed');
		expect(feedAddress({ post: 12 })).toBe('/feed?post=12');
		expect(feedAddress({ rows: 40, open: { what: 'comment', id: 7 } })).toBe(
			'/feed?rows=40&open=comment-7'
		);
	});
});

describe('the moderation queue', () => {
	it('has an address with what was skipped, and with two posts to compare', () => {
		expect(moderationAddress()).toBe('/moderation');
		expect(moderationAddress({ skipped: [5, 9] })).toBe('/moderation?skipped=5.9');
		expect(moderationAddress({ english: [5], pair: [5, 9] })).toBe(
			'/moderation?pair=5.9&english=5'
		);
		expect(moderationAddress({ skipped: [5], pair: [3, 4] })).toBe(
			'/moderation?pair=3.4&skipped=5'
		);
	});

	it.each([
		['1284', 1284],
		[' #1284 ', 1284],
		[`${HUB}/problems/1284`, 1284],
		[`${HUB}/ideas/7?comments=40#comment`, 7],
		['/problems/7', 7],
		['0', undefined],
		['12 84', undefined],
		['the one about boats', undefined],
		[`${HUB}/problems`, undefined],
		['99999999999', undefined],
		['', undefined]
	])('reads the number of a post in %j', (text, number) => {
		expect(readPostNumber(text)).toBe(number);
	});
});

it('reads the number of a task the same way', () => {
	expect(['#12', ' 12 ', `${HUB}/tasks/12?saved=yes`].map(readTaskNumber)).toEqual([12, 12, 12]);
	expect([`${HUB}/problems/12`, 'doors', '0', ''].map(readTaskNumber)).toEqual(
		Array.from({ length: 4 }, () => undefined)
	);
});
