import {
	defaultMarkdownSerializer,
	MarkdownParser,
	MarkdownSerializer
} from 'prosemirror-markdown';
import { DOMParser, Schema, type Node } from 'prosemirror-model';
import {
	articleMarkdown,
	isWebAddress,
	markdown,
	pictureOf,
	writePicture,
	type ArticlePicture
} from './markdown.ts';

// What the editor holds while someone writes. It is read from Markdown and written back to it: what
// the hub keeps is the Markdown.

const tight = { tight: { default: true } };

export const schema = new Schema({
	nodes: {
		doc: { content: '(block | heading | picture)+' },
		paragraph: {
			content: 'inline*',
			group: 'block',
			parseDOM: [{ tag: 'p' }],
			toDOM: () => ['p', 0]
		},
		quote: {
			content: 'block+',
			group: 'block',
			defining: true,
			parseDOM: [{ tag: 'blockquote' }],
			toDOM: () => ['blockquote', 0]
		},
		code_block: {
			content: 'text*',
			group: 'block',
			marks: '',
			code: true,
			defining: true,
			parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }],
			toDOM: () => ['pre', ['code', 0]]
		},
		bullets: {
			content: 'list_item+',
			group: 'block',
			attrs: tight,
			parseDOM: [{ tag: 'ul' }],
			toDOM: () => ['ul', 0]
		},
		numbers: {
			content: 'list_item+',
			group: 'block',
			attrs: { ...tight, order: { default: 1, validate: 'number' } },
			parseDOM: [
				{ tag: 'ol', getAttrs: (dom) => ({ order: Number(dom.getAttribute('start') ?? 1) || 1 }) }
			],
			toDOM: (node) => ['ol', { start: node.attrs.order as number }, 0]
		},
		list_item: {
			content: 'paragraph block*',
			defining: true,
			parseDOM: [{ tag: 'li' }],
			toDOM: () => ['li', 0]
		},
		// Only an article has these two: nothing typed or pasted anywhere else becomes one.
		heading: {
			// One line: Markdown has no other.
			content: 'text*',
			defining: true,
			attrs: { level: { default: 1, validate: 'number' } },
			toDOM: (node) => [node.attrs.level === 1 ? 'h2' : 'h3', 0]
		},
		picture: {
			attrs: { id: { validate: 'string' }, says: { default: '', validate: 'string' } },
			toDOM: (node) => [
				'img',
				{ 'data-picture': node.attrs.id as string, alt: node.attrs.says as string }
			]
		},
		text: { group: 'inline' },
		line_break: {
			inline: true,
			group: 'inline',
			selectable: false,
			parseDOM: [{ tag: 'br' }],
			toDOM: () => ['br'],
			leafText: () => '\n'
		}
	},
	marks: {
		link: {
			attrs: { href: { validate: 'string' } },
			inclusive: false,
			parseDOM: [
				{
					tag: 'a[href]',
					getAttrs: (dom) => {
						const href = dom.getAttribute('href') ?? '';
						return isWebAddress(href) && { href };
					}
				}
			],
			toDOM: (mark) => ['a', { href: mark.attrs.href as string, rel: 'nofollow noopener' }, 0]
		},
		italic: {
			parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }],
			toDOM: () => ['em', 0]
		},
		bold: {
			parseDOM: [
				// A page copied from some sites is one big <b> that is not bold.
				{ tag: 'b', getAttrs: (dom) => dom.style.fontWeight !== 'normal' && null },
				{ tag: 'strong' },
				{
					style: 'font-weight',
					getAttrs: (value) => /^(bold(er)?|[6-9]\d{2})$/.test(value) && null
				}
			],
			toDOM: () => ['strong', 0]
		},
		strike: {
			parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }],
			toDOM: () => ['s', 0]
		},
		code: {
			code: true,
			excludes: 'bold italic strike code',
			parseDOM: [{ tag: 'code' }],
			toDOM: () => ['code', 0]
		}
	}
});

// The names on the left are those of markdown.ts.
const READ: MarkdownParser['tokens'] = {
	paragraph: { block: 'paragraph' },
	blockquote: { block: 'quote' },
	fence: { block: 'code_block', noCloseToken: true },
	bullet_list: { block: 'bullets' },
	ordered_list: {
		block: 'numbers',
		getAttrs: (token) => ({ order: Number(token.attrGet('start') ?? 1) })
	},
	list_item: { block: 'list_item' },
	softbreak: { node: 'line_break' },
	hardbreak: { node: 'line_break' },
	em: { mark: 'italic' },
	strong: { mark: 'bold' },
	s: { mark: 'strike' },
	link: { mark: 'link', getAttrs: (token) => ({ href: token.attrGet('href') ?? '' }) },
	code_inline: { mark: 'code', noCloseToken: true }
};
const parser = new MarkdownParser(schema, markdown, READ);
const articleParser = new MarkdownParser(schema, articleMarkdown, {
	...READ,
	heading: { block: 'heading', getAttrs: (token) => ({ level: token.tag === 'h2' ? 1 : 2 }) },
	picture: { node: 'picture', getAttrs: (token) => ({ ...pictureOf(token) }) }
});

/** What is pasted in an article, from a page or from another article. */
export const articlePaste = new DOMParser(schema, [
	{ tag: 'h1, h2', node: 'heading', attrs: { level: 1 } },
	{ tag: 'h3, h4, h5, h6', node: 'heading', attrs: { level: 2 } },
	{
		tag: 'img[data-picture]',
		node: 'picture',
		getAttrs: (dom) => ({ id: dom.dataset.picture ?? '', says: dom.getAttribute('alt') ?? '' })
	},
	...DOMParser.fromSchema(schema).rules
]);

const { nodes: write, marks } = defaultMarkdownSerializer;

const serializer = new MarkdownSerializer(
	{
		paragraph: write.paragraph!,
		quote: write.blockquote!,
		code_block: write.code_block!,
		list_item: write.list_item!,
		numbers: write.ordered_list!,
		bullets: (state, node) => {
			state.renderList(node, '  ', () => '- ');
		},
		heading: (state, node) => {
			state.write(node.attrs.level === 1 ? '## ' : '### ');
			state.renderInline(node, false);
			state.closeBlock(node);
		},
		picture: (state, node) => {
			state.write(writePicture(node.attrs as ArticlePicture));
			state.closeBlock(node);
		},
		text: (state, node, parent, index) => {
			const text = node.text ?? '';
			// After a new line, "1." or "-" would start a list.
			const first = index > 0 && parent.child(index - 1).type.name === 'line_break';
			state.text(first ? state.esc(text, true) : text, !first);
		},
		line_break: (state, _node, parent, index) => {
			if (index < parent.childCount - 1) state.write('\n');
		}
	},
	{
		italic: marks.em!,
		bold: marks.strong!,
		strike: { open: '~~', close: '~~', mixable: true, expelEnclosingWhitespace: true },
		code: marks.code!,
		link: {
			open: '[',
			close: (_state, mark) => `](${(mark.attrs.href as string).replace(/[()\\]/g, '\\$&')})`,
			mixable: true
		}
	},
	{ hardBreakNodeName: 'line_break' }
);

export function fromMarkdown(text: string): Node {
	return parser.parse(text);
}

export function fromArticle(text: string): Node {
	return articleParser.parse(text);
}

export function toMarkdown(doc: Node): string {
	return serializer.serialize(doc).trim();
}
