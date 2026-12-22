import MarkdownIt from 'markdown-it';

// The one reader of what people write. The server uses it to show a text, and the editor to open
// one again: both understand the same signs.

/**
 * The only links people can write: an address of the web, with a dot in its name. Some browsers take
 * "https://two words" for one.
 */
export function isWebAddress(address: string): boolean {
	return /^https?:\/\/[^\s/?#]+\.[^\s/?#]\S*$/i.test(address) && URL.canParse(address);
}

/**
 * Bold, italics, struck text, links, lists, quotes and code: nothing else has a meaning. HTML,
 * headings, tables and pictures from other sites stay the text they are.
 */
export const markdown = new MarkdownIt('zero', { linkify: true }).enable([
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
markdown.validateLink = isWebAddress;
// Only what starts with http is an address: "notes.txt" and "0.9.16" are not.
markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });
