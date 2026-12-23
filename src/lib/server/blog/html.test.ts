import { expect, it } from 'vitest';
import { readArticle } from '../../writing/written.ts';
import { drawBlocks } from './html.ts';

const ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const html = (text: string) =>
	drawBlocks(readArticle(text), (id) =>
		id === ID ? { address: 'https://hub.example/p', width: 4, height: 3 } : undefined
	);

it('writes each thing the editor knows', () => {
	expect(html('## One\n\nA **b** *c* ~~d~~ `e`\nf')).toBe(
		'<h2>One</h2><p>A <strong>b</strong> <em>c</em> <s>d</s> <code>e</code><br>f</p>'
	);
	expect(html('- a\n  - b\n- c\n\n3. d')).toBe(
		'<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol start="3"><li>d</li></ol>'
	);
	expect(html('> a\n\n```\n<b>\n```')).toBe(
		'<blockquote><p>a</p></blockquote><pre><code>&lt;b&gt;</code></pre>'
	);
	expect(html('[a](https://example.com/?b=1&c=2)')).toBe(
		'<p><a href="https://example.com/?b=1&amp;c=2" rel="noopener">a</a></p>'
	);
	expect(html(`![A "hill"](picture:${ID})`)).toBe(
		'<figure><img src="https://hub.example/p" alt="A &quot;hill&quot;" width="4" height="3" loading="lazy"></figure>'
	);
});

it('never lets through what someone typed', () => {
	const typed = [
		'<script>alert(1)</script>',
		'<img src=x onerror=alert(1)>',
		'## <svg onload=alert(1)>',
		'[a](javascript:alert(1))',
		'[a](https://example.com/"onmouseover="alert(1))',
		'https://example.com/"><script>alert(1)</script>',
		'[<b>a</b>](https://example.com)',
		`![" onerror="alert(1)](picture:${ID})`,
		'`<script>`',
		'- <iframe src="https://example.com">',
		'&lt;script&gt;'
	];
	for (const one of typed) {
		// Every tag is one of ours, with what we write in it and nothing else.
		const left = html(one)
			.replace(/<\/?(p|h2|h3|ul|li|strong|em|s|code|figure)>/g, '')
			.replace(/<a href="https:\/\/[^"<>]*" rel="noopener">|<\/a>/g, '')
			.replace(/<img src="[^"<>]*" alt="[^"<>]*" width="4" height="3" loading="lazy">/g, '');
		expect(left, one).not.toMatch(/[<>]/);
	}
});

it('leaves out a picture that is not of this post', () => {
	expect(html(`a\n\n![b](picture:${ID.replace('0a', '0b')})`)).toBe('<p>a</p>');
});
