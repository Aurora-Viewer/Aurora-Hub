import MarkdownIt, { type StateBlock, type Token } from 'markdown-it';

// The one reader of what people write. The server uses it to show a text, and the editor to open
// one again: both understand the same signs.

/**
 * The only links people can write: an address of the web, with a dot in its name. Some browsers take
 * "https://two words" for one.
 */
export function isWebAddress(address: string): boolean {
	return /^https?:\/\/[^\s/?#]+\.[^\s/?#]\S*$/i.test(address) && URL.canParse(address);
}

function newReader() {
	const reader = new MarkdownIt('zero', { linkify: true }).enable([
		'linkify',
		'fence',
		'blockquote',
		'list',
		'newline',
		'escape',
		'backticks',
		'strikethrough',
		'emphasis',
		'link',
		'autolink',
		'balance_pairs',
		'fragments_join'
	]);
	reader.validateLink = isWebAddress;
	// Only what starts with http is an address: "notes.txt" and "0.9.16" are not.
	reader.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });
	return reader;
}

/**
 * Bold, italics, struck text, links, lists, quotes and code: nothing else has a meaning. HTML,
 * headings, tables and pictures from other sites stay the text they are.
 */
export const markdown = newReader();

/** A picture of an article: its number on the hub, and what it shows. */
export interface ArticlePicture {
	id: string;
	says: string;
}

/**
 * An article has headings too, and its pictures between its paragraphs: lines of their own, out of the
 * lists and the quotes. The pictures are those that were added to it, by their number: the address of
 * another site stays the text it is.
 */
export const articleMarkdown = newReader();

/** Adds the lines that look like this. */
function addLine(
	name: string,
	like: RegExp,
	write: (state: StateBlock, found: RegExpExecArray) => void
): void {
	articleMarkdown.block.ruler.before(
		'paragraph',
		name,
		(state, line, _last, silent) => {
			if (state.level > 0) return false;
			const start = (state.bMarks[line] ?? 0) + (state.tShift[line] ?? 0);
			const found = like.exec(state.src.slice(start, state.eMarks[line]));
			if (!found || silent) return !!found;
			state.line = line + 1;
			write(state, found);
			return true;
		},
		{ alt: ['paragraph'] }
	);
}

// The title of an article is above its text, which has two levels.
addLine(
	'heading',
	/^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/,
	(state, [, signs = '', words = '']) => {
		const tag = signs.length < 3 ? 'h2' : 'h3';
		state.push('heading_open', tag, 1);
		const inside = state.push('inline', '', 0);
		inside.content = words;
		inside.children = [];
		state.push('heading_close', tag, -1);
	}
);

addLine(
	'picture',
	/^!\[((?:\\.|[^\\\]])*)\]\(picture:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\)\s*$/,
	(state, [, says = '', id = '']) => {
		state.push('picture', 'img', 0).meta = { id, says: says.replace(/\\(.)/g, '$1') };
	}
);

/** The picture of a token, from the rule above. */
export const pictureOf = (token: Token): ArticlePicture => token.meta as unknown as ArticlePicture;

/** The line that says a picture of an article. */
export const writePicture = ({ id, says }: ArticlePicture): string =>
	`![${says.replace(/\s+/g, ' ').replace(/[\\[\]]/g, '\\$&')}](picture:${id})`;
