import {
	baseKeymap,
	chainCommands,
	lift,
	setBlockType,
	toggleMark,
	wrapIn
} from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import {
	InputRule,
	inputRules,
	textblockTypeInputRule,
	undoInputRule,
	wrappingInputRule
} from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { Slice, type Attrs, type MarkType, type Node, type NodeType } from 'prosemirror-model';
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { EditorState, Selection, type Command } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { fromMarkdown, schema, toMarkdown } from './document.ts';
import { isWebAddress } from './markdown.ts';
import { goOn } from './resume.ts';

// The box where people write, on ProseMirror. Editor.svelte draws what is around it, and loads this
// file only once it is on the page.

const { nodes, marks } = schema;

export const TOOLS = ['bold', 'italic', 'strike', 'bullets', 'numbers', 'quote', 'code'] as const;
export type Tool = (typeof TOOLS)[number];

/** What the buttons and the form need to know, after each change. */
export interface Now {
	text: string;
	empty: boolean;
	on: Tool[];
	/** The address of the link the cursor is in. */
	link: string | undefined;
}

/** The closest block of these types around the cursor. */
function around(state: EditorState, types: NodeType[]): { node: Node; at: number } | undefined {
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 0; depth--) {
		const node = $from.node(depth);
		if (types.includes(node.type)) return { node, at: $from.before(depth) };
	}
	return undefined;
}

function hasMark(state: EditorState, type: MarkType): boolean {
	const { empty, from, to, $from } = state.selection;
	if (empty) return !!type.isInSet(state.storedMarks ?? $from.marks());
	return state.doc.rangeHasMark(from, to, type);
}

/** The link around the cursor, or the first one of what is selected, from one end to the other. */
function linkAt(state: EditorState): { href: string; from: number; to: number } | undefined {
	const { from, to } = state.selection;
	let found: { href: string; from: number; to: number } | undefined;
	state.doc.nodesBetween(
		Math.max(0, from - 1),
		Math.min(state.doc.content.size, to + 1),
		(node, at) => {
			const mark = marks.link.isInSet(node.marks);
			if (!mark || at + node.nodeSize < from || at > to) return;
			const href = mark.attrs.href as string;
			if (!found) found = { href, from: at, to: at + node.nodeSize };
			else if (found.href === href && found.to === at) found.to = at + node.nodeSize;
		}
	);
	return found;
}

/** A list, the other kind of list, or no list any more. */
function toList(type: NodeType): Command {
	return (state, dispatch) => {
		const list = around(state, [nodes.bullets, nodes.numbers]);
		if (!list) return wrapInList(type)(state, dispatch);
		if (list.node.type === type) return liftListItem(nodes.list_item)(state, dispatch);
		dispatch?.(state.tr.setNodeMarkup(list.at, type));
		return true;
	};
}

const toQuote: Command = (state, dispatch) =>
	around(state, [nodes.quote]) ? lift(state, dispatch) : wrapIn(nodes.quote)(state, dispatch);

/** Words in a line, or whole lines. */
const toCode: Command = (state, dispatch) => {
	const { empty, $from, $to } = state.selection;
	if ($from.parent.type === nodes.code_block) {
		return setBlockType(nodes.paragraph)(state, dispatch);
	}
	const lines = empty ? $from.parent.childCount === 0 : !$from.sameParent($to);
	return lines
		? setBlockType(nodes.code_block)(state, dispatch)
		: toggleMark(marks.code)(state, dispatch);
};

const COMMANDS: Record<Tool, Command> = {
	bold: toggleMark(marks.bold),
	italic: toggleMark(marks.italic),
	strike: toggleMark(marks.strike),
	bullets: toList(nodes.bullets),
	numbers: toList(nodes.numbers),
	quote: toQuote,
	code: toCode
};

const newLine: Command = (state, dispatch) => {
	dispatch?.(state.tr.replaceSelectionWith(nodes.line_break.create()).scrollIntoView());
	return true;
};

/** `**words**` becomes bold at its last star. */
function markRule(pattern: RegExp, type: MarkType, attrs?: (match: RegExpMatchArray) => Attrs) {
	return new InputRule(pattern, (state, match, start, end) => {
		const [whole, before = '', words = ''] = match;
		if (state.doc.resolve(start).parent.type.spec.code || hasMark(state, marks.code)) return null;
		const from = start + before.length;
		const open = whole.indexOf(words, before.length) - before.length;
		return state.tr
			.delete(from + open + words.length, end)
			.delete(from, from + open)
			.addMark(from, from + words.length, type.create(attrs?.(match)))
			.removeStoredMark(type);
	});
}

const rules = inputRules({
	rules: [
		wrappingInputRule(/^\s*[-*]\s$/, nodes.bullets),
		wrappingInputRule(
			/^(\d{1,4})\.\s$/,
			nodes.numbers,
			(match) => ({ order: Number(match[1]) }),
			(match, node) => node.childCount + Number(node.attrs.order) === Number(match[1])
		),
		wrappingInputRule(/^\s*>\s$/, nodes.quote),
		textblockTypeInputRule(/^```$/, nodes.code_block),
		markRule(/(^|[^*])\*\*([^\s*](?:[^*]*[^\s*])?)\*\*$/, marks.bold),
		markRule(/(^|[^*\w])\*([^\s*](?:[^*]*[^\s*])?)\*$/, marks.italic),
		markRule(/(^|[^_\w])_([^\s_](?:[^_]*[^\s_])?)_$/, marks.italic),
		markRule(/(^|[^~])~~([^\s~](?:[^~]*[^\s~])?)~~$/, marks.strike),
		markRule(/(^|[^`])`([^`]+)`$/, marks.code),
		markRule(/(^|[^!])\[([^\][]+)\]\((https?:\/\/[^\s()]+)\)$/, marks.link, (match) => ({
			href: match[3]
		}))
	]
});

interface Around {
	text: string;
	/** What a screen reader says of the box. */
	attributes: () => Record<string, string>;
	/** It is being sent: what is typed meanwhile would be lost, so it does not show. */
	busy: () => boolean;
	onchange: (now: Now) => void;
	onpictures: (files: File[]) => void;
	onlink: () => void;
	onsend: () => void;
}

/** The text without any Markdown read in it, for who pastes with Shift. */
function asTyped(text: string): Node {
	const paragraphs = text.trim().split(/(?:\r?\n){2,}/);
	return nodes.doc.create(
		null,
		paragraphs.map((lines) => {
			const line = lines
				.split(/\r?\n/)
				.flatMap((one) => [nodes.line_break.create(), ...(one ? [schema.text(one)] : [])]);
			return nodes.paragraph.create(null, line.slice(1));
		})
	);
}

/** What a text adds where the cursor is: one paragraph goes on in the line it is put in. */
function partOf(doc: Node): Slice {
	const open = doc.childCount === 1 && doc.firstChild?.type === nodes.paragraph ? 1 : 0;
	return new Slice(doc.content, open, open);
}

/** The pictures of what is pasted, when it is not a text that has some. */
function picturesOf(data: DataTransfer | null): File[] {
	if (!data || data.getData('text/plain')) return [];
	return [...data.files].filter((file) => file.type.startsWith('image/'));
}

export class Writer {
	readonly #view: EditorView;

	constructor(place: HTMLElement, around: Around) {
		const plugins = [
			rules,
			keymap({
				'Mod-b': COMMANDS.bold,
				'Mod-i': COMMANDS.italic,
				'Mod-e': COMMANDS.code,
				'Mod-Shift-x': COMMANDS.strike,
				'Mod-Shift-7': COMMANDS.numbers,
				'Mod-Shift-8': COMMANDS.bullets,
				'Mod-Shift-9': COMMANDS.quote,
				'Mod-k': () => {
					around.onlink();
					return true;
				},
				'Mod-Enter': () => {
					around.onsend();
					return true;
				},
				'Mod-z': undo,
				'Mod-y': redo,
				'Shift-Mod-z': redo,
				Backspace: undoInputRule,
				'Shift-Enter': chainCommands((state, dispatch) => {
					if (!state.selection.$from.parent.type.spec.code) return false;
					dispatch?.(state.tr.insertText('\n').scrollIntoView());
					return true;
				}, newLine),
				Enter: splitListItem(nodes.list_item),
				// Only where it changes something: elsewhere it goes to the next field.
				Tab: sinkListItem(nodes.list_item),
				'Shift-Tab': liftListItem(nodes.list_item)
			}),
			keymap(baseKeymap),
			history()
		];
		const open = (text: string) => EditorState.create({ doc: fromMarkdown(text), plugins });
		this.#view = new EditorView(place, {
			state: open(around.text),
			attributes: around.attributes,
			// A phone writes what was copied, or said aloud, as if it was typed at once.
			handleTextInput: (view, from, to, text) => {
				const { state } = view;
				if (text.length < 4 || state.doc.resolve(from).parent.type.spec.code) return false;
				const written = fromMarkdown(text);
				const only = written.childCount === 1 ? written.firstChild : undefined;
				if (
					only?.type === nodes.paragraph &&
					only.childCount < 2 &&
					!only.firstChild?.marks.length
				) {
					return false;
				}
				const step = state.tr.replaceRange(from, to, partOf(written));
				view.dispatch(step.scrollIntoView());
				return true;
			},
			clipboardTextParser: (text, _context, plain) =>
				partOf(plain ? asTyped(text) : fromMarkdown(text)),
			clipboardTextSerializer: (slice) =>
				toMarkdown(nodes.doc.createAndFill(null, slice.content) ?? nodes.doc.create()),
			handlePaste: (view, event) => {
				const files = picturesOf(event.clipboardData);
				if (files.length > 0) {
					around.onpictures(files);
					return true;
				}
				// An address pasted on words makes them a link.
				const typed = event.clipboardData?.getData('text/plain').trim() ?? '';
				if (view.state.selection.empty || !isWebAddress(typed)) return false;
				this.setLink(typed);
				return true;
			},
			dispatchTransaction: (step) => {
				const { state } = this.#view;
				this.#view.updateState(step.docChanged && around.busy() ? state : state.apply(step));
				around.onchange(this.now());
			}
		});
	}

	now(): Now {
		const { state } = this.#view;
		const { doc } = state;
		const list = around(state, [nodes.bullets, nodes.numbers])?.node.type;
		const on: Record<Tool, boolean> = {
			bold: hasMark(state, marks.bold),
			italic: hasMark(state, marks.italic),
			strike: hasMark(state, marks.strike),
			bullets: list === nodes.bullets,
			numbers: list === nodes.numbers,
			quote: !!around(state, [nodes.quote]),
			code: hasMark(state, marks.code) || !!around(state, [nodes.code_block])
		};
		return {
			text: toMarkdown(doc),
			empty:
				doc.childCount === 1 && doc.firstChild?.type === nodes.paragraph && doc.content.size === 2,
			on: TOOLS.filter((tool) => on[tool]),
			link: linkAt(state)?.href
		};
	}

	/** Takes another text, without a way back to the one before. */
	open(text: string) {
		const { state } = this.#view;
		this.#view.updateState(EditorState.create({ doc: fromMarkdown(text), plugins: state.plugins }));
	}

	/** Goes on after what was typed before the editor was there. */
	goOn(text: string, from: number, to: number) {
		this.#view.dispatch(goOn(this.#view.state, text, from, to).scrollIntoView());
		this.focus();
	}

	press(tool: Tool) {
		COMMANDS[tool](this.#view.state, this.#view.dispatch.bind(this.#view), this.#view);
		this.focus();
	}

	/** Makes a link of what is selected, changes the one around the cursor, or writes the address. */
	setLink(href: string) {
		const { state } = this.#view;
		const { empty, from, to } = state.selection;
		const mark = marks.link.create({ href });
		const old = linkAt(state);
		const step = state.tr;
		if (old && (empty || (old.from <= from && old.to >= to))) {
			step.addMark(old.from, old.to, mark);
		} else if (empty) {
			step.insert(from, schema.text(href, [mark])).insertText(' ');
		} else {
			step.addMark(from, to, mark);
			step.setSelection(Selection.near(step.doc.resolve(to), -1));
		}
		this.#view.dispatch(step.removeStoredMark(marks.link).scrollIntoView());
		this.focus();
	}

	removeLink() {
		const { state } = this.#view;
		const old = linkAt(state);
		if (old) this.#view.dispatch(state.tr.removeMark(old.from, old.to, marks.link));
		this.focus();
	}

	/** Says again to the box what is around it: its words for a screen reader, or that it waits. */
	refresh() {
		this.#view.setProps({});
	}

	focus() {
		this.#view.focus();
	}

	close() {
		this.#view.destroy();
	}
}
