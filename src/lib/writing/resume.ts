import { EditorState, Selection, type Transaction } from 'prosemirror-state';
import { fromMarkdown } from './document.ts';

/**
 * Someone started to write before the editor was there. It goes on where they are in that text, with
 * the space or the new line they just typed: Markdown does not keep those at the end of a text.
 */
export function goOn(state: EditorState, text: string, at: number): Transaction {
	const before = text.slice(0, at);
	const last = /\s*$/.exec(before)?.[0] ?? '';
	const place = Selection.atEnd(fromMarkdown(before)).to;
	const step = state.tr;
	const { doc } = step;
	if (before.trim() === '') return step.setSelection(Selection.atStart(doc));
	// In the middle of a line, the space is already in the text.
	const spaces = at < text.length && !last.includes('\n') ? last.length : 0;
	const here = doc.resolve(Math.min(place + spaces, doc.content.size));
	step.setSelection(Selection.near(here, -1));
	if (text.slice(at).trim() !== '' || last === '') return step;
	if (last.includes('\n')) return step.split(step.selection.from);
	// After "**bold** ", what follows is not bold any more.
	return step.insert(step.selection.from, state.schema.text(' ')).setStoredMarks([]);
}
