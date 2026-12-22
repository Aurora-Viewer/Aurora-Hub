import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { fromMarkdown, toMarkdown } from './document.ts';
import { goOn } from './resume.ts';

/** What the text becomes when the editor takes over at "|", or on what is between two, and "new" is typed. */
function typed(whole: string): string {
	const [before = '', selected = '', after] = whole.split('|');
	const text = before + selected + (after ?? '');
	const from = before.length;
	const to = after === undefined ? from : from + selected.length;
	const state = EditorState.create({ doc: fromMarkdown(text) });
	const next = state.apply(goOn(state, text, from, to));
	return toMarkdown(next.apply(next.tr.insertText('new')).doc);
}

describe('writing before the editor is there', () => {
	it.each([
		['Some wor|', 'Some wornew'],
		['Some |', 'Some new'],
		['Some | words', 'Some new words'],
		['So|me words', 'Sonewme words'],
		['One **bold** |', 'One **bold** new'],
		['One\n|', 'One\n\nnew'],
		['One\n\nTwo\n\n|', 'One\n\nTwo\n\nnew'],
		['One\n\nTw|o', 'One\n\nTwnewo'],
		['One\n\n|Two', 'One\n\nnewTwo'],
		['|', 'new'],
		['  |', 'new'],
		['|One', 'newOne']
	])('goes on where the cursor was: %j', (whole, after) => {
		expect(typed(whole)).toBe(after);
	});

	it.each([
		['|Some words|', 'new'],
		['Some |words|', 'Some new'],
		['|Some| words', 'new words'],
		['|One\n\nTwo **bold**|', 'new'],
		['One\n\n|Two|', 'One\n\nnew']
	])('replaces what was selected: %j', (whole, after) => {
		expect(typed(whole)).toBe(after);
	});
});
