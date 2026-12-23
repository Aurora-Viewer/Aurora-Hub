import { describe, expect, it } from 'vitest';
import { plainText, readWritten } from '../../writing/written.ts';
import { forGitHub, issueOf, type PostToTell } from './issue-text.ts';

const post: PostToTell = {
	of: 'post',
	id: 1284,
	kind: 'problem',
	title: 'My <b>hat</b> is gone',
	body: 'It was **there**.',
	steps: null,
	viewer: null,
	why: null,
	votes: 1,
	pictures: 0
};

describe('what people wrote, on GitHub', () => {
	it('keeps its signs', () => {
		for (const written of [
			'One **bold**, *italic*ish, ~~struck~~ and *both **at** once*',
			'- one\n- two\n\n  and more\n\n3. three\n4. four',
			'> quoted\n>\n> - with a list',
			'```\nlet a = `b`;\n```',
			'A [link](<https://example.com/a_b>) and <https://example.com/>'
		]) {
			expect(readWritten(forGitHub(written)), written).toEqual(readWritten(written));
		}
	});

	it('calls nobody, and points at no other issue', () => {
		const there = forGitHub('Thanks @someone, like #12 and GH-7, not a@b or C# or "# "');
		expect(there.replaceAll('&#8203;', ' ')).not.toMatch(/@\w|#\d|GH-\d/);
		expect(there).toContain('C#');
	});

	it('has no HTML, and no sign that was not one', () => {
		expect(forGitHub('<img src=x> &amp; a* b*')).toBe('\\<img src=x\\> \\&amp; a\\* b\\*');
		expect(forGitHub('one\n1986\\. a year\n\\- no list')).toBe(
			'one\\\n1986\\. a year\\\n\\- no list'
		);
		expect(plainText(forGitHub('2 * 3 * 4 _ | $x$'))).toBe('2 * 3 * 4 _ | $x$');
	});

	it('cannot leave a piece of code', () => {
		expect(forGitHub('````\n```\n@someone\n````')).toBe('````\n```\n@someone\n````');
		expect(forGitHub('``a ` b``')).toBe('``a ` b``');
	});
});

describe('the issue of a post', () => {
	it('says where it comes from, and nobody by name', () => {
		const { title, body } = issueOf('https://hub.example', post);
		expect(title).toBe('My <b>hat</b> is gone');
		expect(body).toBe(
			[
				'It was **there**.',
				'---',
				'From Aurora Hub: https://hub.example/problems/1284',
				'1 person has this problem. Whoever follows it reads there how it goes.'
			].join('\n\n')
		);
	});

	it('has its details', () => {
		const { body } = issueOf('https://hub.example', {
			...post,
			kind: 'idea',
			why: 'It would help.',
			viewer: 'Aurora 0.9.16\nWindows 11',
			votes: 12,
			pictures: 2
		});
		expect(body).toContain('### Why it would help\n\nIt would help.');
		expect(body).toContain('### Aurora\n\n```\nAurora 0.9.16\nWindows 11\n```');
		expect(body).toContain('https://hub.example/ideas/1284');
		expect(body).toContain('12 people want this, and it has 2 pictures there.');
	});

	it('is in English first, with what they wrote under it', () => {
		const { title, body } = issueOf('https://hub.example', {
			...post,
			title: 'Mon *chapeau* de @nova',
			body: 'Il **vole**, voir #12.',
			steps: 'Le mettre.',
			viewer: 'Aurora 0.9.16',
			english: {
				title: 'My hat',
				body: 'It **flies**, see #12, says @nova.',
				steps: 'Put it on.',
				why: null
			}
		});
		expect(title).toBe('My hat');
		expect(body).toBe(
			[
				'It **flies**, see #&#8203;12, says @&#8203;nova.',
				'### How to see it\n\nPut it on.',
				'### Aurora\n\n```\nAurora 0.9.16\n```',
				'### What they wrote',
				'The text above is a translation by AI.',
				'**Mon \\*chapeau\\* de @&#8203;nova**',
				'Il **vole**, voir #&#8203;12.',
				'Le mettre.',
				'---',
				'From Aurora Hub: https://hub.example/problems/1284',
				'1 person has this problem. Whoever follows it reads there how it goes.'
			].join('\n\n')
		);
	});
});
