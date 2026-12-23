import type { Node, ResolvedPos } from 'prosemirror-model';
import { EditorState, Selection, TextSelection, type Transaction } from 'prosemirror-state';
import { fromMarkdown } from './document.ts';

/** The spaces and the new lines just before a place in a text. */
const spacesBefore = (text: string, at: number) => /\s*$/.exec(text.slice(0, at))?.[0] ?? '';

/** Where a place in a text is, once the text is a document. */
function placeIn(doc: Node, text: string, at: number, read: typeof fromMarkdown): ResolvedPos {
	const before = text.slice(0, at);
	if (before.trim() === '') return Selection.atStart(doc).$from;
	const { to } = Selection.atEnd(read(before));
	if (text.slice(at).trim() === '') return doc.resolve(Math.min(to, doc.content.size));
	const last = spacesBefore(text, at);
	// At the start of a line: past the end of the one before.
	if (last.includes('\n')) return Selection.near(doc.resolve(to + 1)).$from;
	// In the middle of a line, the space is already in the document.
	return doc.resolve(Math.min(to + last.length, doc.content.size));
}

/**
 * Someone started to write before the editor was there. It goes on where they are in that text, with
 * what they selected, and with the space or the new line they just typed: Markdown does not keep
 * those at the end of a text.
 */
export function goOn(
	state: EditorState,
	text: string,
	from: number,
	to: number,
	read = fromMarkdown
): Transaction {
	const step = state.tr;
	const { doc } = step;
	const end = placeIn(doc, text, to, read);
	if (from !== to) {
		return step.setSelection(TextSelection.between(placeIn(doc, text, from, read), end));
	}
	if (text.slice(0, to).trim() === '') return step.setSelection(Selection.atStart(doc));
	step.setSelection(Selection.near(end, -1));
	const last = spacesBefore(text, to);
	if (text.slice(to).trim() !== '' || last === '') return step;
	if (last.includes('\n')) return step.split(step.selection.from);
	// After "**bold** ", what follows is not bold any more.
	return step.insert(step.selection.from, state.schema.text(' ')).setStoredMarks([]);
}
