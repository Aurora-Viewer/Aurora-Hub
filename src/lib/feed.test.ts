import { describe, expect, it } from 'vitest';
import { readFeedPlace, writeFeedPlace, type FeedPlace } from './feed.ts';

const read = (text: string) => readFeedPlace(new URLSearchParams(text));
const plain: FeedPlace = { rows: 20, post: undefined, all: [], open: undefined };

describe('the address of the wall', () => {
	it('says what is shown and what is open', () => {
		const place: FeedPlace = {
			rows: 40,
			post: 12,
			all: [3, 7],
			open: { what: 'remove-comment', id: 34 }
		};
		expect(writeFeedPlace(place)).toBe('rows=40&post=12&all=3.7&open=remove-comment-34');
		expect(read(writeFeedPlace(place))).toEqual(place);
		expect(read('open=new')).toEqual({ ...plain, open: { what: 'new' } });
	});

	it('says nothing of what is already so', () => {
		expect(writeFeedPlace(plain)).toBe('');
		expect(read('')).toEqual(plain);
	});

	it('leaves out what is odd in it', () => {
		const odd = 'rows=many&post=-2&all=3.x.3.0&open=burn-3';
		expect(read(odd)).toEqual({ ...plain, all: [3] });
		for (const open of ['edit', 'edit-', 'edit-0', 'new-3', 'edit-comment', 'edit-9999999999'])
			expect(read(`open=${open}`).open).toBeUndefined();
	});
});
