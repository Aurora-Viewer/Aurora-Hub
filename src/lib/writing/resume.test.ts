import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { fromMarkdown, toMarkdown } from './document.ts';
import { goOn } from './resume.ts';

/** What the text becomes when the editor takes over at "|" and "new" is typed. */
function typed(whole: string): string {
	const at = whole.indexOf('|');
	const text = whole.replace('|', '');
	const state = EditorState.create({ doc: fromMarkdown(text) });
	const next = state.apply(goOn(state, text, at));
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
		['|', 'new'],
		['  |', 'new'],
		['|One', 'newOne']
	])('goes on where the cursor was: %j', (whole, after) => {
		expect(typed(whole)).toBe(after);
	});
});
