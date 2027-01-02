import type { ArticleBlock, Inline } from '../../writing/written.ts';

// The text of a post as HTML, for Aurora's site. It is made here from what the hub read in the Markdown,
// one known thing after the other: nothing that was typed ever goes in it as it is.

const SIGNS: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};
const say = (text: string) => text.replace(/[&<>"']/g, (sign) => SIGNS[sign] ?? '');

const MARKS = { bold: 'strong', italic: 'em', strike: 's', code: 'code' } as const;

function line(inside: Inline[]): string {
	return inside
		.map((one) => {
			// The archive is for the team: a post of the blog never leads to it.
			if (one.kind === 'text' || one.kind === 'entry') return say(one.text);
			if (one.kind === 'break') return '<br>';
			if (one.kind === 'link') {
				return `<a href="${say(one.address)}" rel="noopener">${line(one.inside)}</a>`;
			}
			const words = one.kind === 'code' ? say(one.text) : line(one.inside);
			return `<${MARKS[one.kind]}>${words}</${MARKS[one.kind]}>`;
		})
		.join('');
}

/** What an item of a list has, without a paragraph around its only line. */
function item(blocks: ArticleBlock[], picture: Draw): string {
	const [first, ...rest] = blocks;
	return first?.kind === 'paragraph'
		? line(first.inside) + drawBlocks(rest, picture)
		: drawBlocks(blocks, picture);
}

function draw(block: ArticleBlock, picture: Draw): string {
	switch (block.kind) {
		case 'paragraph':
			return `<p>${line(block.inside)}</p>`;
		case 'heading': {
			// The title of the post is above it.
			const tag = block.level === 1 ? 'h2' : 'h3';
			return `<${tag}>${line(block.inside)}</${tag}>`;
		}
		case 'code':
			return `<pre><code>${say(block.text)}</code></pre>`;
		case 'quote':
			return `<blockquote>${drawBlocks(block.inside, picture)}</blockquote>`;
		case 'list': {
			const items = block.items.map((one) => `<li>${item(one, picture)}</li>`).join('');
			if (block.from === undefined) return `<ul>${items}</ul>`;
			return `<ol${block.from === 1 ? '' : ` start="${String(block.from)}"`}>${items}</ol>`;
		}
		case 'picture': {
			const { address, width, height } = picture(block.id) ?? {};
			if (!address) return '';
			const size = `width="${String(width)}" height="${String(height)}"`;
			return `<figure><img src="${say(address)}" alt="${say(block.says)}" ${size} loading="lazy"></figure>`;
		}
	}
}

/** Where a picture of the post is. Nothing for one that is not of this post. */
type Draw = (id: string) => { address: string; width: number; height: number } | undefined;

export function drawBlocks(blocks: ArticleBlock[], picture: Draw): string {
	return blocks.map((one) => draw(one, picture)).join('');
}
